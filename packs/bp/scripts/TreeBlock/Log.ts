import type { ItemStack } from "@minecraft/server";
import { TreeBlock } from "./TreeBlock.ts";
import { TreeSpecies } from "../TreeSpecies.ts";

export class Log extends TreeBlock {
    /** Stripped logs count too, so stripping a trunk by accident doesn't make it impossible to fell. */
    static matches(typeId: string): boolean {
        return TreeSpecies.ofLog(typeId) !== undefined;
    }

    /**
     * Vanilla logs break into bits of their own texture, from the particles that tools/make-break-particles.mjs
     * writes; wood and hyphae look like their logs. Logs from other add-ons break into plain wood chips.
     */
    protected override get breakParticle(): string {
        const id = this.permutation.type.id;
        if (!id.startsWith("minecraft:")) {
            return "tree_feller:break_wood";
        }
        const log = id.slice("minecraft:".length).replace(/_wood$/, "_log").replace(/_hyphae$/, "_stem");
        return `tree_feller:break_${log}`;
    }

    get species(): TreeSpecies {
        // Logs are only made from blocks that match.
        return TreeSpecies.ofLog(this.permutation.type.id)!;
    }

    drops(): ItemStack[] {
        const item = this.item;
        return item ? [item] : [];
    }
}
