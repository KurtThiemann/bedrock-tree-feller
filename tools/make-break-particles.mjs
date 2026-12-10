// Writes a block-breaking particle for every vanilla block a tree can be made of, pointing at the game's own
// block texture. A particle has only one texture, so each needs its own file. Run with:
//   node tools/make-break-particles.mjs
import { mkdirSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const OUTPUT = new URL("../packs/rp/particles/break/", import.meta.url);

/** Block name (logs; wood and hyphae use their log's particle) → side texture in the vanilla resource pack. */
const TEXTURES = {
    oak_log: "textures/blocks/log_oak",
    spruce_log: "textures/blocks/log_spruce",
    birch_log: "textures/blocks/log_birch",
    jungle_log: "textures/blocks/log_jungle",
    acacia_log: "textures/blocks/log_acacia",
    dark_oak_log: "textures/blocks/log_big_oak",
    mangrove_log: "textures/blocks/mangrove_log_side",
    cherry_log: "textures/blocks/cherry_log_side",
    pale_oak_log: "textures/blocks/pale_oak_log_side",
    poplar_log: "textures/blocks/poplar_log_side",
    crimson_stem: "textures/blocks/huge_fungus/crimson_log_side",
    warped_stem: "textures/blocks/huge_fungus/warped_stem_side",
    stripped_oak_log: "textures/blocks/stripped_oak_log",
    stripped_spruce_log: "textures/blocks/stripped_spruce_log",
    stripped_birch_log: "textures/blocks/stripped_birch_log",
    stripped_jungle_log: "textures/blocks/stripped_jungle_log",
    stripped_acacia_log: "textures/blocks/stripped_acacia_log",
    stripped_dark_oak_log: "textures/blocks/stripped_dark_oak_log",
    stripped_mangrove_log: "textures/blocks/stripped_mangrove_log_side",
    stripped_cherry_log: "textures/blocks/stripped_cherry_log_side",
    stripped_pale_oak_log: "textures/blocks/stripped_pale_oak_log_side",
    stripped_poplar_log: "textures/blocks/stripped_poplar_log_side",
    stripped_crimson_stem: "textures/blocks/huge_fungus/stripped_crimson_stem_side",
    stripped_warped_stem: "textures/blocks/huge_fungus/stripped_warped_stem_side",
    bee_nest: "textures/blocks/bee_nest_side",
};

/** Bits of a block flying apart: random quarter-size squares of its texture, like the game's own. */
function particle(identifier, texture, tint) {
    const components = {
        "minecraft:emitter_rate_instant": { num_particles: 20 },
        "minecraft:emitter_lifetime_once": { active_time: 0 },
        "minecraft:emitter_shape_box": {
            half_dimensions: [0.4, 0.4, 0.4],
            direction: ["math.random(-1, 1)", 1, "math.random(-1, 1)"],
        },
        "minecraft:particle_initial_speed": "math.random(0, 4)",
        "minecraft:particle_lifetime_expression": { max_lifetime: "0.2 / (math.random(0, 1) * 0.9 + 0.1)" },
        "minecraft:particle_motion_dynamic": { linear_acceleration: [0, -9.8, 0], linear_drag_coefficient: 0.5 },
        "minecraft:particle_motion_collision": { collision_radius: 0.1, coefficient_of_restitution: 0.1, collision_drag: 5 },
        "minecraft:particle_appearance_billboard": {
            size: ["0.0375 + v.particle_random_1 * 0.0375", "0.0375 + v.particle_random_1 * 0.0375"],
            facing_camera_mode: "lookat_xyz",
            uv: {
                texture_width: 16,
                texture_height: 16,
                uv: ["math.floor(v.particle_random_2 * 13)", "math.floor(v.particle_random_3 * 13)"],
                uv_size: [4, 4],
            },
        },
        "minecraft:particle_appearance_lighting": {},
    };
    if (tint) {
        components["minecraft:particle_appearance_tinting"] = { color: tint };
    }
    return {
        format_version: "1.10.0",
        particle_effect: {
            description: {
                identifier,
                basic_render_parameters: { material: "particles_alpha", texture },
            },
            components,
        },
    };
}

mkdirSync(OUTPUT, { recursive: true });
for (const file of readdirSync(OUTPUT)) {
    rmSync(new URL(file, OUTPUT));
}
const write = (name, json) => writeFileSync(new URL(`${name}.particle.json`, OUTPUT), `${JSON.stringify(json, null, 2)}\n`);
for (const [block, texture] of Object.entries(TEXTURES)) {
    write(block, particle(`tree_feller:break_${block}`, texture));
}
// For logs from other add-ons, whose textures we can't know: plain bark-brown chips.
write("wood", particle("tree_feller:break_wood", "textures/particle/tree_feller_chips", [0.45, 0.33, 0.2, 1]));
console.log(`wrote ${Object.keys(TEXTURES).length + 1} particles to ${OUTPUT.pathname}`);
