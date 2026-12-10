import { type BlockPermutation, ItemStack, MolangVariableMap, type RGB, type Vector3 } from "@minecraft/server";
import type { Terrain } from "../Terrain.ts";
import { TreeBlock } from "./TreeBlock.ts";

export class Leaves extends TreeBlock {
    private static readonly PARTICLE = "tree_feller:leaf_burst";
    /** Leaf colours in a temperate biome; leaves not listed here are tinted like oak. */
    private static readonly COLORS: Record<string, RGB> = {
        "minecraft:oak_leaves": Leaves.rgb(0x77ab2f),
        "minecraft:birch_leaves": Leaves.rgb(0x80a755),
        "minecraft:spruce_leaves": Leaves.rgb(0x619961),
        "minecraft:mangrove_leaves": Leaves.rgb(0x8db127),
        "minecraft:cherry_leaves": Leaves.rgb(0xf2b5cf),
        "minecraft:azalea_leaves": Leaves.rgb(0x5f7f2f),
        "minecraft:azalea_leaves_flowered": Leaves.rgb(0x8a6fa8),
        "minecraft:pale_oak_leaves": Leaves.rgb(0xa3a89a),
        "minecraft:red_poplar_leaves": Leaves.rgb(0xb8402c),
        "minecraft:orange_poplar_leaves": Leaves.rgb(0xd9822b),
        "minecraft:yellow_poplar_leaves": Leaves.rgb(0xe0c13c),
        "minecraft:nether_wart_block": Leaves.rgb(0x7b0a0a),
        "minecraft:warped_wart_block": Leaves.rgb(0x16837f),
        "minecraft:shroomlight": Leaves.rgb(0xf09a4a),
    };
    private static readonly PATTERN =
        /(_leaves|_leaves_flowered)$|^minecraft:(nether_wart_block|warped_wart_block|shroomlight)$/;

    /** Only natural leaves count; leaves placed by players don't make something a tree. */
    static matches(permutation: BlockPermutation): boolean {
        return Leaves.PATTERN.test(permutation.type.id) && permutation.getAllStates()["persistent_bit"] !== true;
    }

    /** Vanilla-like drops without shears: saplings, sticks and apples. */
    drops(): ItemStack[] {
        const id = this.permutation.type.id;
        const drops: ItemStack[] = [];
        const sapling = this.sapling();
        if (sapling && Math.random() < (id === "minecraft:jungle_leaves" ? 0.025 : 0.05)) {
            drops.push(...Leaves.stack(sapling));
        }
        if (id.endsWith("_leaves") && Math.random() < 0.02) {
            drops.push(...Leaves.stack("minecraft:stick", 1 + Math.floor(Math.random() * 2)));
        }
        if ((id === "minecraft:oak_leaves" || id === "minecraft:dark_oak_leaves") && Math.random() < 0.005) {
            drops.push(...Leaves.stack("minecraft:apple"));
        }
        return drops;
    }

    /** A puff of leaf bits, for when the leaves hit the ground. */
    scatter(terrain: Terrain, location: Vector3): void {
        const variables = new MolangVariableMap();
        variables.setColorRGB("variable.color", Leaves.COLORS[this.permutation.type.id] ?? Leaves.COLORS["minecraft:oak_leaves"]);
        terrain.spawnParticle(Leaves.PARTICLE, location, variables);
    }

    private sapling(): string | undefined {
        const id = this.permutation.type.id;
        if (id === "minecraft:azalea_leaves") {
            return "minecraft:azalea";
        }
        if (id === "minecraft:azalea_leaves_flowered") {
            return "minecraft:flowering_azalea";
        }
        if (/^minecraft:(red|orange|yellow)_poplar_leaves$/.test(id)) {
            return "minecraft:poplar_sapling";
        }
        if (id.endsWith("_leaves") && id !== "minecraft:mangrove_leaves") {
            return id.replace(/_leaves$/, "_sapling");
        }
        return undefined;
    }

    private static rgb(hex: number): RGB {
        return { red: ((hex >> 16) & 0xff) / 255, green: ((hex >> 8) & 0xff) / 255, blue: (hex & 0xff) / 255 };
    }

    private static stack(itemId: string, amount = 1): ItemStack[] {
        try {
            return [new ItemStack(itemId, amount)];
        } catch {
            return []; // no such item, e.g. a sapling for custom leaves
        }
    }
}
