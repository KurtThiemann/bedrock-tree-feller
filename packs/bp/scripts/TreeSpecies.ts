/**
 * The kind of tree a log belongs to, read from its name: oak logs, stripped oak logs and oak wood are all oak.
 * A tree only takes logs and leaves of its own kind, so it doesn't drag parts of the tree next to it along.
 */
export class TreeSpecies {
    private static readonly LOG_PATTERN = /^(.+:)(?:stripped_)?(.+?)_(?:log|wood|stem|hyphae)$/;
    /** Vanilla trees whose leaves aren't simply named after them. */
    private static readonly LEAVES: Record<string, string[]> = {
        "minecraft:oak": ["minecraft:oak_leaves", "minecraft:azalea_leaves", "minecraft:azalea_leaves_flowered"],
        "minecraft:poplar": ["minecraft:red_poplar_leaves", "minecraft:orange_poplar_leaves", "minecraft:yellow_poplar_leaves"],
        "minecraft:crimson": ["minecraft:nether_wart_block", "minecraft:shroomlight"],
        "minecraft:warped": ["minecraft:warped_wart_block", "minecraft:shroomlight"],
    };

    /** Break sounds of trees that don't sound like plain wood. */
    private static readonly BREAK_SOUNDS: Record<string, string> = {
        "minecraft:cherry": "break.cherry_wood",
        "minecraft:crimson": "dig.stem",
        "minecraft:warped": "dig.stem",
    };

    private constructor(private readonly id: string) {}

    /** The species of a log, stripped or not, or undefined if `typeId` isn't a log. */
    static ofLog(typeId: string): TreeSpecies | undefined {
        const match = TreeSpecies.LOG_PATTERN.exec(typeId);
        return match ? new TreeSpecies(match[1] + match[2]) : undefined;
    }

    get breakSound(): string {
        return TreeSpecies.BREAK_SOUNDS[this.id] ?? "dig.wood";
    }

    hasLog(typeId: string): boolean {
        return TreeSpecies.ofLog(typeId)?.id === this.id;
    }

    /** Trees from other add-ons may name their leaves any way, so they take all leaves, like before species. */
    hasLeaves(typeId: string): boolean {
        const vanilla = this.id.startsWith("minecraft:");
        const leaves = TreeSpecies.LEAVES[this.id] ?? (vanilla ? [`${this.id}_leaves`] : undefined);
        return !leaves || leaves.includes(typeId);
    }
}
