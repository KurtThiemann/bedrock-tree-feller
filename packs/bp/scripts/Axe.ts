import { type ContainerSlot, EquipmentSlot, type ItemStack, type Player } from "@minecraft/server";

/** The axe in a player's main hand. */
export class Axe {
    private constructor(
        private readonly slot: ContainerSlot,
        private readonly item: ItemStack,
    ) {}

    static isAxe(item: ItemStack | undefined): item is ItemStack {
        return !!item && (item.hasTag("minecraft:is_axe") || item.typeId.endsWith("_axe"));
    }

    static inMainhand(player: Player): Axe | undefined {
        const slot = player.getComponent("minecraft:equippable")?.getEquipmentSlot(EquipmentSlot.Mainhand);
        const item = slot?.getItem();
        return slot && Axe.isAxe(item) ? new Axe(slot, item) : undefined;
    }

    /**
     * Wears the axe down for cutting `blocks` more blocks, honouring Unbreaking. Returns false and leaves the
     * axe alone if it would break before the work is done.
     */
    use(blocks: number): boolean {
        const durability = this.item.getComponent("minecraft:durability");
        if (!durability) {
            return true;
        }
        const unbreaking = this.item.getComponent("minecraft:enchantable")?.getEnchantment("unbreaking")?.level ?? 0;
        let damage = 0;
        for (let i = 0; i < blocks; i++) {
            if (Math.random() < 1 / (unbreaking + 1)) {
                damage++;
            }
        }
        if (durability.damage + damage >= durability.maxDurability) {
            return false;
        }
        durability.damage += damage;
        this.slot.setItem(this.item);
        return true;
    }
}
