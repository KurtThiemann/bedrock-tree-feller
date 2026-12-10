import type { Dimension, ItemStack, Vector3 } from "@minecraft/server";
import { BlockDisplay } from "./BlockDisplay.ts";
import type { Hinge } from "./Hinge.ts";
import type { PillarAxis } from "../TreeBlock/TreeBlock.ts";

/** Block displays that turn around the same hinge as one rigid body. */
export class DisplayGroup {
    private readonly displays: BlockDisplay[] = [];

    constructor(
        private readonly dimension: Dimension,
        private readonly hinge: Hinge,
    ) {}

    get size(): number {
        return this.displays.length;
    }

    add(block: Vector3, item: ItemStack, axis: PillarAxis = "y"): void {
        const display = BlockDisplay.spawn(this.dimension, block, item, axis, this.hinge);
        if (display) {
            this.displays.push(display);
        }
    }

    set angle(degrees: number) {
        for (const display of this.displays) {
            display.angle = degrees;
        }
    }

    remove(): void {
        for (const display of this.displays) {
            display.remove();
        }
        this.displays.length = 0;
    }
}
