import type { Block, Dimension, ItemStack, MolangVariableMap, Vector3 } from "@minecraft/server";
import { Leaves } from "./TreeBlock/Leaves.ts";

/** Block access for one dimension, tolerant of unloaded chunks. */
export class Terrain {
    /** Blocks a falling tree passes through, besides other trees' leaves. Anything else that isn't air or liquid stops it. */
    private static readonly PASSABLE = new Set([
        "short_grass", "tall_grass", "fern", "large_fern", "deadbush", "dead_bush", "snow_layer", "vine",
        "glow_lichen", "sculk_vein", "seagrass", "kelp", "leaf_litter", "wildflowers", "pink_petals", "web",
        "sweet_berry_bush", "bush", "firefly_bush", "short_dry_grass", "tall_dry_grass", "dandelion", "poppy",
        "blue_orchid", "allium", "azure_bluet", "oxeye_daisy", "cornflower", "lily_of_the_valley", "wither_rose",
        "lilac", "peony", "rose_bush", "sunflower", "torchflower", "pitcher_plant", "brown_mushroom",
        "red_mushroom", "wheat", "carrots", "potatoes", "beetroot", "reeds", "sugar_cane", "torch", "soul_torch",
        "redstone_torch", "rail", "lever", "redstone_wire", "hanging_roots", "crimson_roots", "warped_roots",
        "nether_sprouts", "crimson_fungus", "warped_fungus", "moss_carpet", "tripwire", "tripwire_hook",
        "cave_vines",
    ]);
    private static readonly PASSABLE_SUFFIX = /_(tulip|sapling|propagule|carpet|button|pressure_plate|rail|torch|vines)$/;

    constructor(readonly dimension: Dimension) {}

    getBlock(location: Vector3): Block | undefined {
        try {
            return this.dimension.getBlock(location);
        } catch {
            return undefined;
        }
    }

    /** Whether the block at `location` stops a falling tree. Unloaded blocks do. */
    isObstacle(location: Vector3): boolean {
        const block = this.getBlock(location);
        if (!block) {
            return true;
        }
        if (block.isAir || block.isLiquid || Leaves.matches(block.permutation)) {
            return false;
        }
        const name = block.typeId.replace(/^minecraft:/, "");
        return !Terrain.PASSABLE.has(name) && !Terrain.PASSABLE_SUFFIX.test(block.typeId);
    }

    clear(location: Vector3): void {
        this.getBlock(location)?.setType("minecraft:air");
    }

    spawnItem(item: ItemStack, location: Vector3): void {
        try {
            this.dimension.spawnItem(item, location);
        } catch {
            // unloaded
        }
    }

    spawnParticle(id: string, location: Vector3, variables?: MolangVariableMap): void {
        try {
            this.dimension.spawnParticle(id, location, variables);
        } catch {
            // unloaded
        }
    }

    /** `point`, moved up out of obstacles by at most a few blocks. */
    freeSpotAbove(point: Vector3): Vector3 {
        for (let up = 0; up < 4; up++) {
            const candidate = { x: point.x, y: point.y + up, z: point.z };
            if (!this.isObstacle(Terrain.cell(candidate))) {
                return candidate;
            }
        }
        return point;
    }

    private static cell(point: Vector3): Vector3 {
        return { x: Math.floor(point.x), y: Math.floor(point.y), z: Math.floor(point.z) };
    }
}
