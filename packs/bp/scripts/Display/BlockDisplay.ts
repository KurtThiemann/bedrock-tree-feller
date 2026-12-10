import { type Dimension, type Entity, EquipmentSlot, type ItemStack, type Vector3 } from "@minecraft/server";
import type { Hinge } from "./Hinge.ts";
import type { PillarAxis } from "../TreeBlock/TreeBlock.ts";

/**
 * A block shown by an entity holding it as an item. The entity stays where the block was, so it is lit like
 * the block was; its model turns around a hinge by the angle set from the script. Displays despawn by themselves
 * after a minute, in case the script stops before removing them.
 */
export class BlockDisplay {
    static readonly ENTITY_TYPE = "tree_feller:falling_block";
    private static readonly AXIS_IDS: Record<PillarAxis, number> = { y: 0, x: 1, z: 2 };

    private constructor(private readonly entity: Entity) {}

    static spawn(dimension: Dimension, block: Vector3, item: ItemStack, axis: PillarAxis, hinge: Hinge): BlockDisplay | undefined {
        const location = { x: block.x + 0.5, y: block.y, z: block.z + 0.5 };
        let display: BlockDisplay | undefined;
        try {
            display = new BlockDisplay(dimension.spawnEntity(BlockDisplay.ENTITY_TYPE, location, { initialRotation: 0 }));
            display.setHinge(location, hinge);
            display.setProperty("block_axis", BlockDisplay.AXIS_IDS[axis]);
            display.hold(item);
            return display;
        } catch (e) {
            console.warn(`[tree-feller] could not spawn block display: ${e}`);
            display?.remove();
            return undefined;
        }
    }

    set angle(degrees: number) {
        if (this.entity.isValid) {
            this.setProperty("angle", degrees);
        }
    }

    remove(): void {
        try {
            if (this.entity.isValid) {
                this.entity.remove();
            }
        } catch {
            // already gone
        }
    }

    /** Model space is in pixels (1/16 block), with Z pointing the other way from the world's. */
    private setHinge(location: Vector3, hinge: Hinge): void {
        const { pivot, direction } = hinge;
        this.setProperty("pivot_x", (pivot.x - location.x) * 16);
        this.setProperty("pivot_y", (pivot.y - location.y) * 16);
        this.setProperty("pivot_z", (location.z - pivot.z) * 16);
        this.setProperty("yaw", -direction.heading);
    }

    private hold(item: ItemStack): void {
        try {
            this.entity.runCommand(`replaceitem entity @s slot.weapon.mainhand 0 ${item.typeId} 1`);
        } catch (e) {
            console.warn(`[tree-feller] could not give ${item.typeId} to block display: ${e}`);
        }
    }

    private setProperty(name: string, value: number): void {
        this.entity.setProperty(`tree_feller:${name}`, value);
    }
}
