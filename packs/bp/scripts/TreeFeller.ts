import {
    type BlockPermutation,
    type Dimension,
    GameMode,
    type Player,
    type PlayerBreakBlockAfterEvent,
    type Vector3,
    world,
} from "@minecraft/server";
import { Axe } from "./Axe.ts";
import { Direction } from "./Direction.ts";
import { Hinge } from "./Display/Hinge.ts";
import { Log } from "./TreeBlock/Log.ts";
import { Terrain } from "./Terrain.ts";
import { Tree } from "./Tree.ts";
import { TreeFall } from "./TreeFall.ts";

/** Cutting a log with an axe fells the tree above it. Sneaking breaks a single log. */
export class TreeFeller {
    /** Trees fall away from the player, turned up to this many degrees to either side. */
    private static readonly DIRECTION_SPREAD = 20;

    private readonly falling = new Set<string>();

    register(): void {
        world.afterEvents.playerBreakBlock.subscribe((event) => this.onBlockBroken(event));
    }

    /**
     * Fells the tree above the log at `cut`, which the player just broke. Returns false if there is no tree or
     * the axe can't take it, so the break stays a normal block break.
     */
    fell(player: Player, dimension: Dimension, cut: Vector3, cutPermutation: BlockPermutation): boolean {
        const key = `${dimension.id}:${cut.x},${cut.y},${cut.z}`;
        if (this.falling.has(key)) {
            return false;
        }
        const terrain = new Terrain(dimension);
        const tree = Tree.find(terrain, cut, cutPermutation);
        if (!tree.isNatural) {
            return false;
        }
        const creative = player.getGameMode() === GameMode.Creative;
        if (!creative && !this.wearAxe(player, tree)) {
            return false;
        }

        const spread = (Math.random() * 2 - 1) * TreeFeller.DIRECTION_SPREAD;
        const direction = Direction.away(player.location, { x: cut.x + 0.5, y: cut.y, z: cut.z + 0.5 }).turned(spread);
        const hinge = Hinge.atTrunkBase(tree.logs.map((log) => log.location), direction);
        this.falling.add(key);
        void new TreeFall(tree, hinge, terrain, player, !creative).run().finally(() => this.falling.delete(key));
        return true;
    }

    private onBlockBroken(event: PlayerBreakBlockAfterEvent): void {
        const { player, block, brokenBlockPermutation, itemStackBeforeBreak, dimension } = event;
        if (player.isSneaking || !Axe.isAxe(itemStackBeforeBreak) || !Log.matches(brokenBlockPermutation.type.id)) {
            return;
        }
        try {
            this.fell(player, dimension, block.location, brokenBlockPermutation);
        } catch (e) {
            console.warn(`[tree-feller] felling failed: ${e}`);
        }
    }

    /** The game already took durability for the cut log; this pays for the rest. */
    private wearAxe(player: Player, tree: Tree): boolean {
        const axe = Axe.inMainhand(player);
        if (!axe) {
            return false;
        }
        if (!axe.use(tree.logs.length - 1)) {
            player.onScreenDisplay.setActionBar("Your axe is too worn to fell this tree");
            return false;
        }
        return true;
    }
}
