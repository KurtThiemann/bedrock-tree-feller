import { EntityDamageCause, type ItemStack, type Player, type Vector3 } from "@minecraft/server";
import type { Terrain } from "../Terrain.ts";
import { TreeBlock } from "./TreeBlock.ts";

/**
 * A bee nest on the trunk. It breaks when the tree hits the ground, and its bees come out angry at the feller.
 * Players who want the nest have to take it down with Silk Touch first.
 *
 * Scripts can't see the bees inside a nest or break it the way a player does (which is what releases them),
 * so the nest's own bees are lost and a nest's worth of new ones comes out instead.
 */
export class BeeNest extends TreeBlock {
    private static readonly BEES = 3;

    static matches(typeId: string): boolean {
        return typeId === "minecraft:bee_nest";
    }

    protected override get breakParticle(): string {
        return "tree_feller:break_bee_nest";
    }

    /** Breaking a nest without Silk Touch drops nothing. */
    drops(): ItemStack[] {
        return [];
    }

    /** Like breaking a nest in creative, felling in creative releases no bees. */
    override land(terrain: Terrain, location: Vector3, feller: Player, survival: boolean): void {
        super.land(terrain, location, feller, survival);
        if (!survival) {
            return;
        }
        for (let i = 0; i < BeeNest.BEES; i++) {
            this.releaseBee(terrain, location, feller);
        }
    }

    private releaseBee(terrain: Terrain, location: Vector3, feller: Player): void {
        try {
            const bee = terrain.dimension.spawnEntity("minecraft:bee", location, { spawnEvent: "minecraft:spawn_adult" });
            // Bees go after whoever hurts them.
            if (feller.isValid) {
                bee.applyDamage(1, { cause: EntityDamageCause.entityAttack, damagingEntity: feller });
            }
        } catch (e) {
            console.warn(`[tree-feller] could not release bee: ${e}`);
        }
    }
}
