import { BlockPermutation, EquipmentSlot, GameMode, ItemStack, type Vector3 } from "@minecraft/server";
import { type SimulatedPlayer, type Test, register } from "@minecraft/server-gametest";
import { BlockDisplay } from "../scripts/Display/BlockDisplay.ts";
import { Direction } from "../scripts/Direction.ts";
import { Hinge } from "../scripts/Display/Hinge.ts";
import { Terrain } from "../scripts/Terrain.ts";
import { Tree } from "../scripts/Tree.ts";
import { TreeFeller } from "../scripts/TreeFeller.ts";

const TRUNK = { x: 2, z: 3 };
const TRUNK_HEIGHT = 5;

/** An oak-like tree on the floor (y=1): trunk from y=2 to y=6, leaves from y=5 to y=7. */
function buildTree(test: Test): number {
    for (let y = 2; y < 2 + TRUNK_HEIGHT; y++) {
        test.setBlockType("minecraft:oak_log", { x: TRUNK.x, y, z: TRUNK.z });
    }
    let leaves = 0;
    for (let y = 5; y <= 7; y++) {
        const r = y === 7 ? 1 : 2;
        for (let dx = -r; dx <= r; dx++) {
            for (let dz = -r; dz <= r; dz++) {
                const corner = Math.abs(dx) === r && Math.abs(dz) === r;
                const trunk = dx === 0 && dz === 0 && y < 2 + TRUNK_HEIGHT;
                if (!corner && !trunk) {
                    test.setBlockType("minecraft:oak_leaves", { x: TRUNK.x + dx, y, z: TRUNK.z + dz });
                    leaves++;
                }
            }
        }
    }
    return leaves;
}

/** Entities near the trunk. Tests run side by side, so keep `radius` small enough to stay out of the others. */
function count(test: Test, filter: { type: string }, item?: string, radius = 12): number {
    const centre = test.worldLocation({ x: TRUNK.x, y: 4, z: TRUNK.z });
    const entities = test.getDimension().getEntities({ ...filter, location: centre, maxDistance: radius });
    if (!item) {
        return entities.length;
    }
    let total = 0;
    for (const e of entities) {
        const stack = e.getComponent("minecraft:item")?.itemStack;
        if (stack?.typeId === item) {
            total += stack.amount;
        }
    }
    return total;
}

/** A survival player with an axe next to the tree. Simulated players need a few ticks before they can hold items. */
function spawnFeller(test: Test, then: (player: SimulatedPlayer) => void): void {
    const player = test.spawnSimulatedPlayer({ x: 0, y: 2, z: TRUNK.z }, "feller", GameMode.Survival);
    test.runAfterDelay(5, () => {
        player.getComponent("minecraft:equippable")!.setEquipment(EquipmentSlot.Mainhand, new ItemStack("minecraft:iron_axe"));
        test.runAfterDelay(5, () => then(player));
    });
}

/** Breaks the bottom log, which is `log`, the way a player would, then hands it to the feller. */
function cut(test: Test, player: SimulatedPlayer, log = "minecraft:oak_log"): boolean {
    const origin: Vector3 = { x: TRUNK.x, y: 2, z: TRUNK.z };
    test.setBlockType("minecraft:air", origin);
    const dimension = test.getDimension();
    const location = test.worldBlockLocation(origin);
    const permutation = BlockPermutation.resolve(log);
    return new TreeFeller().fell(player, dimension, location, permutation);
}

/** Where the test tree would stop if felled now by a player standing at x=0. */
function stopAngle(test: Test): number {
    const terrain = new Terrain(test.getDimension());
    const cut = test.worldBlockLocation({ x: TRUNK.x, y: 2, z: TRUNK.z });
    const tree = Tree.find(terrain, cut, BlockPermutation.resolve("minecraft:oak_log"));
    const direction = Direction.away(test.worldLocation({ x: 0, y: 2, z: TRUNK.z }), cut);
    const hinge = Hinge.atTrunkBase(tree.logs.map((log) => log.location), direction);
    return tree.stopAngle(hinge, terrain);
}

function axeDamage(player: SimulatedPlayer): number {
    const axe = player.getComponent("minecraft:equippable")?.getEquipment(EquipmentSlot.Mainhand);
    return axe?.getComponent("minecraft:durability")?.damage ?? -1;
}

register("Felling", "fells_whole_tree", (test) => {
    const leaves = buildTree(test);
    spawnFeller(test, (player) => {
        test.assert(cut(test, player), "tree was not felled");
        test.assertBlockPresent("minecraft:air", { x: TRUNK.x, y: 4, z: TRUNK.z });
        test.assertBlockPresent("minecraft:air", { x: TRUNK.x + 1, y: 6, z: TRUNK.z });
        const damage = axeDamage(player);
        test.assert(damage === TRUNK_HEIGHT - 1, `expected axe damage ${TRUNK_HEIGHT - 1}, got ${damage}`);

        test.runAfterDelay(2, () => {
            const displays = count(test, { type: BlockDisplay.ENTITY_TYPE });
            test.assert(displays === TRUNK_HEIGHT + leaves, `expected ${TRUNK_HEIGHT + leaves} display entities, got ${displays}`);
        });
        test.succeedWhen(() => {
            test.assert(count(test, { type: BlockDisplay.ENTITY_TYPE }) === 0, "display entities still there");
            const logs = count(test, { type: "minecraft:item" }, "minecraft:oak_log");
            // The cut log is dropped by the game itself, which this test skips.
            test.assert(logs === TRUNK_HEIGHT - 1, `expected ${TRUNK_HEIGHT - 1} dropped logs, got ${logs}`);
        });
    });
}).maxTicks(200);

register("Felling", "only_logs_collide", (test) => {
    buildTree(test);
    const open = stopAngle(test);
    // Its leaves reach the ground first, but only the trunk holds the tree up.
    test.assert(open === 90, `the tree came to rest at ${open}° on flat ground instead of lying flat`);

    // Another tree in the way, one block clear of this tree's leaves so it isn't part of this tree.
    const neighbour = (type: string) => {
        for (let x = TRUNK.x + 4; x <= TRUNK.x + 5; x++) {
            for (let y = 3; y <= 7; y++) {
                for (let dz = -1; dz <= 1; dz++) {
                    test.setBlockType(type, { x, y, z: TRUNK.z + dz });
                }
            }
        }
    };
    neighbour("minecraft:oak_leaves");
    const throughLeaves = stopAngle(test);
    neighbour("minecraft:oak_log");
    const againstTrunk = stopAngle(test);

    test.assert(throughLeaves === open, `leaves stopped the tree at ${throughLeaves}° instead of ${open}°`);
    test.assert(againstTrunk < open, `a trunk didn't stop the tree before ${open}°`);
    test.succeed();
});

register("Felling", "trunk_base_passes_terrain_beside_it", (test) => {
    buildTree(test);
    const open = stopAngle(test);

    // A slope rising in front of the stump, as high as the two lowest logs.
    test.setBlockType("minecraft:stone", { x: TRUNK.x + 1, y: 2, z: TRUNK.z });
    test.setBlockType("minecraft:stone", { x: TRUNK.x + 1, y: 3, z: TRUNK.z });
    const besideBase = stopAngle(test);
    // One block higher, it's in the way of the trunk.
    test.setBlockType("minecraft:stone", { x: TRUNK.x + 1, y: 4, z: TRUNK.z });
    const besideTrunk = stopAngle(test);

    test.assert(besideBase === open, `terrain beside the stump stopped the tree at ${besideBase}° instead of ${open}°`);
    test.assert(besideTrunk < open, `terrain in front of the third log didn't stop the tree before ${open}°`);
    test.succeed();
});

register("Felling", "takes_only_its_own_species", (test) => {
    buildTree(test);
    // Azalea leaves grow on oak trunks.
    const azalea = { x: TRUNK.x - 2, y: 5, z: TRUNK.z };
    test.setBlockType("minecraft:azalea_leaves", azalea);
    // A birch tree right next to it: its leaves touch the oak's, and a log touches the trunk diagonally.
    const birchLeaves = { x: TRUNK.x, y: 6, z: TRUNK.z + 3 };
    test.setBlockType("minecraft:birch_leaves", birchLeaves);
    const birchLog = { x: TRUNK.x - 1, y: 3, z: TRUNK.z + 1 };
    test.setBlockType("minecraft:birch_log", birchLog);

    spawnFeller(test, (player) => {
        test.assert(cut(test, player), "tree was not felled");
        test.assertBlockPresent("minecraft:air", azalea);
        test.assertBlockPresent("minecraft:birch_leaves", birchLeaves);
        test.assertBlockPresent("minecraft:birch_log", birchLog);
        test.succeed();
    });
});

register("Felling", "fells_stripped_trunk", (test) => {
    buildTree(test);
    test.setBlockType("minecraft:stripped_oak_log", { x: TRUNK.x, y: 2, z: TRUNK.z });
    test.setBlockType("minecraft:stripped_oak_wood", { x: TRUNK.x, y: 4, z: TRUNK.z });

    spawnFeller(test, (player) => {
        test.assert(cut(test, player, "minecraft:stripped_oak_log"), "a tree cut at a stripped log was not felled");
        test.assertBlockPresent("minecraft:air", { x: TRUNK.x, y: 4, z: TRUNK.z });
        test.assertBlockPresent("minecraft:air", { x: TRUNK.x, y: 6, z: TRUNK.z });
        test.succeed();
    });
});

register("Felling", "ignores_logs_without_leaves", (test) => {
    for (let y = 2; y < 2 + TRUNK_HEIGHT; y++) {
        test.setBlockType("minecraft:oak_log", { x: TRUNK.x, y, z: TRUNK.z });
    }
    spawnFeller(test, (player) => {
        test.assert(!cut(test, player), "a bare log column was felled");
        test.assertBlockPresent("minecraft:oak_log", { x: TRUNK.x, y: 4, z: TRUNK.z });
        test.assert(count(test, { type: BlockDisplay.ENTITY_TYPE }, undefined, 3) === 0, "display entities spawned");
        test.assert(axeDamage(player) === 0, "axe was damaged");
        test.succeed();
    });
});

register("Felling", "bee_nest_releases_angry_bees", (test) => {
    buildTree(test);
    const nest = { x: TRUNK.x, y: 4, z: TRUNK.z + 1 };
    test.setBlockType("minecraft:bee_nest", nest);

    spawnFeller(test, (player) => {
        test.assert(cut(test, player), "tree was not felled");
        test.assertBlockPresent("minecraft:air", nest);

        const health = player.getComponent("minecraft:health")!;
        test.succeedWhen(() => {
            test.assert(count(test, { type: "minecraft:bee" }) > 0, "no bees came out of the nest");
            test.assert(health.currentValue < health.effectiveMax, "the bees haven't stung the feller");
        });
    });
}).maxTicks(400);
