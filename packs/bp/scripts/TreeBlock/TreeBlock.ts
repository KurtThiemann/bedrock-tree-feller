import type { BlockPermutation, ItemStack, Player, Vector3 } from "@minecraft/server";
import type { Terrain } from "../Terrain.ts";

export type PillarAxis = "x" | "y" | "z";

export abstract class TreeBlock {
    constructor(
        readonly location: Vector3,
        readonly permutation: BlockPermutation,
    ) {}

    get centre(): Vector3 {
        return { x: this.location.x + 0.5, y: this.location.y + 0.5, z: this.location.z + 0.5 };
    }

    get item(): ItemStack | undefined {
        return this.permutation.getItemStack(1);
    }

    get axis(): PillarAxis {
        const axis = this.permutation.getAllStates()["pillar_axis"];
        return axis === "x" || axis === "z" ? axis : "y";
    }

    /** The particle the block breaks into where it lands, if any. */
    protected get breakParticle(): string | undefined {
        return undefined;
    }

    /** What the block drops when the fallen tree breaks apart. */
    abstract drops(): ItemStack[];

    /** Takes the block out of the world when the tree starts to fall. */
    remove(terrain: Terrain): void {
        terrain.clear(this.location);
    }

    /** Breaks the block where it came to rest. Blocks only drop items for players in survival. */
    land(terrain: Terrain, location: Vector3, _feller: Player, survival: boolean): void {
        const particle = this.breakParticle;
        if (particle) {
            terrain.spawnParticle(particle, location);
        }
        if (!survival) {
            return;
        }
        for (const item of this.drops()) {
            terrain.spawnItem(item, location);
        }
    }
}
