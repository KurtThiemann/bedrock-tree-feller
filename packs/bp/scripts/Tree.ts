import type { BlockPermutation, Vector3 } from "@minecraft/server";
import { BeeNest } from "./TreeBlock/BeeNest.ts";
import { Leaves } from "./TreeBlock/Leaves.ts";
import { Log } from "./TreeBlock/Log.ts";
import type { Hinge } from "./Display/Hinge.ts";
import type { Terrain } from "./Terrain.ts";
import type { TreeBlock } from "./TreeBlock/TreeBlock.ts";
import type { TreeSpecies } from "./TreeSpecies.ts";

const NEIGHBOURS_6: Vector3[] = [
    { x: 1, y: 0, z: 0 },
    { x: -1, y: 0, z: 0 },
    { x: 0, y: 1, z: 0 },
    { x: 0, y: -1, z: 0 },
    { x: 0, y: 0, z: 1 },
    { x: 0, y: 0, z: -1 },
];
const NEIGHBOURS_26: Vector3[] = [];
for (let x = -1; x <= 1; x++) {
    for (let y = -1; y <= 1; y++) {
        for (let z = -1; z <= 1; z++) {
            if (x || y || z) {
                NEIGHBOURS_26.push({ x, y, z });
            }
        }
    }
}

/**
 * The part of a tree that falls when one of its logs is cut: everything of its species at or above the cut, so a
 * neighbouring tree of another kind keeps its logs and leaves.
 */
export class Tree {
    private static readonly MAX_LOGS = 256;
    private static readonly MAX_LEAVES = 2000;
    private static readonly MAX_RADIUS = 12;
    /** How far leaves may be from a log to belong to the tree, like vanilla leaf decay. */
    private static readonly MAX_LEAF_DISTANCE = 5;
    /** With fewer natural leaves it's a log structure, not a tree. */
    private static readonly MIN_LEAVES = 3;
    /** Trunk layers at the bottom that barely move as the tree tips over, so terrain beside the stump can't stop it. */
    private static readonly LAYERS_WITHOUT_COLLISION = 2;

    private constructor(
        /** The cut log first. */
        readonly logs: Log[],
        readonly nests: BeeNest[],
        /** Nearest to the logs first. */
        readonly leaves: Leaves[],
    ) {}

    /** Finds the tree above a log that was just cut. The cut log is already gone, so its permutation is passed in. */
    static find(terrain: Terrain, cut: Vector3, cutPermutation: BlockPermutation): Tree {
        const cutLog = new Log(cut, cutPermutation);
        const logs = Tree.findLogs(terrain, cutLog);
        const nests = Tree.findNests(terrain, logs, cut.y);
        const leaves = Tree.findLeaves(terrain, logs, cut.y, cutLog.species);
        return new Tree(logs, nests, leaves);
    }

    get cutLog(): Log {
        return this.logs[0];
    }

    get species(): TreeSpecies {
        return this.cutLog.species;
    }

    get blocks(): TreeBlock[] {
        return [...this.logs, ...this.nests, ...this.leaves];
    }

    get isNatural(): boolean {
        return this.leaves.length >= Tree.MIN_LEAVES;
    }

    /**
     * The angle at which the tree comes to rest when it falls around `hinge`: where a log first hits something.
     * Leaves and nests give way, the bottom of the trunk sweeps through whatever is beside the stump, and the
     * tree's own blocks are out of the way by the time it falls.
     */
    stopAngle(hinge: Hinge, terrain: Terrain): number {
        const own = new Set(this.blocks.map((block) => Tree.key(block.location)));
        return hinge.stopAngle(
            this.collidingLogs().map((log) => log.location),
            (location) => !own.has(Tree.key(location)) && terrain.isObstacle(location),
        );
    }

    private collidingLogs(): Log[] {
        const lowest = this.cutLog.location.y + Tree.LAYERS_WITHOUT_COLLISION;
        const upper = this.logs.filter((log) => log.location.y >= lowest);
        return upper.length ? upper : this.logs;
    }

    /** Removes the tree from the world. The cut log is already gone. */
    remove(terrain: Terrain): void {
        for (const block of this.blocks) {
            if (block !== this.cutLog) {
                block.remove(terrain);
            }
        }
    }

    private static findLogs(terrain: Terrain, cutLog: Log): Log[] {
        const cut = cutLog.location;
        const logs = [cutLog];
        const visited = new Set([Tree.key(cut)]);
        for (let i = 0; i < logs.length && logs.length < Tree.MAX_LOGS; i++) {
            for (const n of NEIGHBOURS_26) {
                const p = Tree.offset(logs[i].location, n);
                const inRange =
                    p.y >= cut.y && Math.abs(p.x - cut.x) <= Tree.MAX_RADIUS && Math.abs(p.z - cut.z) <= Tree.MAX_RADIUS;
                if (!inRange || !Tree.visit(visited, p)) {
                    continue;
                }
                const block = terrain.getBlock(p);
                if (block && cutLog.species.hasLog(block.typeId)) {
                    logs.push(new Log(p, block.permutation));
                    if (logs.length >= Tree.MAX_LOGS) {
                        break;
                    }
                }
            }
        }
        return logs;
    }

    /** Bee nests hanging on the logs. */
    private static findNests(terrain: Terrain, logs: Log[], minY: number): BeeNest[] {
        const nests: BeeNest[] = [];
        const visited = new Set(logs.map((log) => Tree.key(log.location)));
        for (const log of logs) {
            for (const n of NEIGHBOURS_6) {
                const p = Tree.offset(log.location, n);
                if (p.y < minY || !Tree.visit(visited, p)) {
                    continue;
                }
                const block = terrain.getBlock(p);
                if (block && BeeNest.matches(block.typeId)) {
                    nests.push(new BeeNest(p, block.permutation));
                }
            }
        }
        return nests;
    }

    private static findLeaves(terrain: Terrain, logs: Log[], minY: number, species: TreeSpecies): Leaves[] {
        const leaves: Leaves[] = [];
        let frontier: Vector3[] = logs.map((log) => log.location);
        const visited = new Set(frontier.map(Tree.key));
        for (let distance = 1; distance <= Tree.MAX_LEAF_DISTANCE && frontier.length; distance++) {
            const next: Vector3[] = [];
            for (const from of frontier) {
                for (const n of NEIGHBOURS_6) {
                    const p = Tree.offset(from, n);
                    if (p.y < minY || !Tree.visit(visited, p)) {
                        continue;
                    }
                    const block = terrain.getBlock(p);
                    if (block && Leaves.matches(block.permutation) && species.hasLeaves(block.typeId)) {
                        leaves.push(new Leaves(p, block.permutation));
                        next.push(p);
                        if (leaves.length >= Tree.MAX_LEAVES) {
                            return leaves;
                        }
                    }
                }
            }
            frontier = next;
        }
        return leaves;
    }

    /** Marks `p` as visited; false if it already was. */
    private static visit(visited: Set<string>, p: Vector3): boolean {
        const key = Tree.key(p);
        if (visited.has(key)) {
            return false;
        }
        visited.add(key);
        return true;
    }

    private static offset(p: Vector3, d: Vector3): Vector3 {
        return { x: p.x + d.x, y: p.y + d.y, z: p.z + d.z };
    }

    private static key(p: Vector3): string {
        return `${p.x},${p.y},${p.z}`;
    }
}
