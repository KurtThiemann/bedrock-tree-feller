import { type Player, system, type Vector3 } from "@minecraft/server";
import { DisplayGroup } from "./Display/DisplayGroup.ts";
import { FallSimulation } from "./FallSimulation.ts";
import type { Hinge } from "./Display/Hinge.ts";
import { Leaves } from "./TreeBlock/Leaves.ts";
import type { Terrain } from "./Terrain.ts";
import type { Tree } from "./Tree.ts";

/**
 * Replaces a tree with block displays, tips them over around the hinge until they hit the ground, then breaks
 * the tree apart where it landed.
 */
export class TreeFall {
    /** Leaves beyond this many displays vanish when the tree starts to fall. */
    private static readonly MAX_DISPLAYS = 320;
    private static readonly SHAKE_TICKS = 8;
    private static readonly HOLD_TICKS = 6;
    private static readonly MAX_TICKS = 400;
    /** Leaf bursts per tick, so a big crown hitting the ground doesn't turn into a cloud. */
    private static readonly LEAF_BURSTS_PER_TICK = 3;

    private readonly displays: DisplayGroup;
    private readonly simulation: FallSimulation;
    private readonly middle: Vector3;
    /** Shown leaves that haven't touched the ground yet. */
    private airborneLeaves: Leaves[] = [];
    private readonly obstacles = new Map<string, boolean>();
    private tick = 0;
    private angle = 0;
    private settledAt: number | undefined;
    private runId: number | undefined;
    private resolve: (() => void) | undefined;

    constructor(
        private readonly tree: Tree,
        private readonly hinge: Hinge,
        private readonly terrain: Terrain,
        private readonly feller: Player,
        private readonly survival: boolean,
    ) {
        const stopAngle = tree.stopAngle(hinge, terrain);
        const reach = hinge.reach(tree.blocks.map((block) => block.location));
        this.simulation = new FallSimulation(reach, stopAngle);
        this.displays = new DisplayGroup(terrain.dimension, hinge);

        const { pivot } = hinge;
        const tip = hinge.rotate({ x: pivot.x, y: pivot.y + reach, z: pivot.z }, stopAngle);
        this.middle = { x: (pivot.x + tip.x) / 2, y: (pivot.y + tip.y) / 2, z: (pivot.z + tip.z) / 2 };
    }

    /** Runs the fall; resolves once the tree has broken apart. */
    run(): Promise<void> {
        return new Promise((resolve) => {
            this.resolve = resolve;
            this.tree.remove(this.terrain);
            for (const block of this.tree.blocks.slice(0, TreeFall.MAX_DISPLAYS)) {
                const item = block.item;
                if (item) {
                    this.displays.add(block.location, item, block.axis);
                    if (block instanceof Leaves) {
                        this.airborneLeaves.push(block);
                    }
                }
            }
            const { pivot } = this.hinge;
            this.playSound(this.tree.species.breakSound, { x: pivot.x, y: pivot.y + 1, z: pivot.z }, 1.2, 0.6);
            this.runId = system.runInterval(() => this.update(), 1);
        });
    }

    private update(): void {
        try {
            this.advance();
        } catch (e) {
            console.warn(`[tree-feller] tree fall failed: ${e}`);
            this.finish();
            return;
        }
        if (this.isOver) {
            this.finish();
        }
    }

    private advance(): void {
        if (this.tick < TreeFall.SHAKE_TICKS) {
            // The trunk creaks and shudders before it lets go.
            this.angle = 0.8 * Math.sin(this.tick * 1.9) * (this.tick / TreeFall.SHAKE_TICKS);
        } else if (this.settledAt === undefined) {
            const step = this.simulation.step();
            this.angle = step.angle;
            if (step.impact !== undefined) {
                this.onImpact(step.impact);
            }
            if (step.settled) {
                this.settledAt = this.tick;
            }
            this.scatterLeavesOnTheGround();
        }
        this.displays.angle = this.angle;
        this.tick++;
    }

    private get isOver(): boolean {
        const held = this.settledAt !== undefined && this.tick > this.settledAt + TreeFall.HOLD_TICKS;
        return held || this.tick >= TreeFall.MAX_TICKS;
    }

    private onImpact(degreesPerTick: number): void {
        const power = Math.min(1, degreesPerTick / 10);
        this.playSound(this.tree.species.breakSound, this.middle, 1 + power, 0.5);
        this.playSound("dig.grass", this.middle, 0.6 + power, 0.6);
        this.shakeCamera(0.05 + 0.2 * power);
    }

    private scatterLeavesOnTheGround(): void {
        const landed: { leaves: Leaves; location: Vector3 }[] = [];
        this.airborneLeaves = this.airborneLeaves.filter((leaves) => {
            const location = this.hinge.rotate(leaves.centre, this.angle);
            if (!this.isObstacle({ x: location.x, y: location.y - 0.5, z: location.z })) {
                return true;
            }
            landed.push({ leaves, location });
            return false;
        });
        for (let i = 0; i < TreeFall.LEAF_BURSTS_PER_TICK && landed.length; i++) {
            const [{ leaves, location }] = landed.splice(Math.floor(Math.random() * landed.length), 1);
            leaves.scatter(this.terrain, location);
            if (i === 0) {
                this.playSound("dig.grass", location, 0.5, 0.9 + Math.random() * 0.3);
            }
        }
    }

    private isObstacle(point: Vector3): boolean {
        const cell = { x: Math.floor(point.x), y: Math.floor(point.y), z: Math.floor(point.z) };
        const key = `${cell.x},${cell.y},${cell.z}`;
        let obstacle = this.obstacles.get(key);
        if (obstacle === undefined) {
            obstacle = this.terrain.isObstacle(cell);
            this.obstacles.set(key, obstacle);
        }
        return obstacle;
    }

    private finish(): void {
        if (this.runId !== undefined) {
            system.clearRun(this.runId);
            this.runId = undefined;
        }
        this.displays.remove();
        // One sound for the whole tree breaking apart; each block only shows its particles.
        this.playSound(this.tree.species.breakSound, this.middle, 1.2, 0.8);
        this.breakApart();
        this.resolve?.();
    }

    /** Breaks every block where it came to rest. The cut log was already broken by the player. */
    private breakApart(): void {
        for (const block of this.tree.blocks) {
            if (block !== this.tree.cutLog) {
                const location = this.terrain.freeSpotAbove(this.hinge.rotate(block.centre, this.angle));
                block.land(this.terrain, location, this.feller, this.survival);
            }
        }
    }

    private playSound(id: string, location: Vector3, volume: number, pitch: number): void {
        try {
            this.terrain.dimension.playSound(id, location, { volume, pitch });
        } catch {
            // unloaded
        }
    }

    private shakeCamera(intensity: number): void {
        const { x, y, z } = this.middle;
        const target = `@a[x=${Math.floor(x)},y=${Math.floor(y)},z=${Math.floor(z)},r=24]`;
        try {
            this.terrain.dimension.runCommand(`camerashake add ${target} ${intensity.toFixed(2)} 0.3 positional`);
        } catch {
            // no players in range
        }
    }
}
