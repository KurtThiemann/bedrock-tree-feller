import type { Vector3 } from "@minecraft/server";
import type { Direction } from "../Direction.ts";

const DEG = Math.PI / 180;

/** A horizontal axis that a tree tips over around, towards `direction`. */
export class Hinge {
    static readonly MAX_ANGLE = 120;

    constructor(
        readonly pivot: Vector3,
        readonly direction: Direction,
    ) {}

    /**
     * Hinges a trunk where its base touches the ground on the side it falls towards, like a real tree: along an
     * edge for a straight fall, nearer a corner for an angled one.
     */
    static atTrunkBase(logs: Vector3[], direction: Direction): Hinge {
        const minY = Math.min(...logs.map((log) => log.y));
        const base = logs.filter((log) => log.y === minY);
        const x0 = Math.min(...base.map((log) => log.x));
        const x1 = Math.max(...base.map((log) => log.x)) + 1;
        const z0 = Math.min(...base.map((log) => log.z));
        const z1 = Math.max(...base.map((log) => log.z)) + 1;
        // How far the base's footprint reaches out from its middle in the fall direction.
        const extent = (Math.abs(direction.x) * (x1 - x0) + Math.abs(direction.z) * (z1 - z0)) / 2;
        const pivot = { x: (x0 + x1) / 2 + direction.x * extent, y: minY, z: (z0 + z1) / 2 + direction.z * extent };
        return new Hinge(pivot, direction);
    }

    /** Where `point` ends up when tipped over by `degrees`. */
    rotate(point: Vector3, degrees: number): Vector3 {
        const { pivot, direction } = this;
        const cos = Math.cos(degrees * DEG);
        const sin = Math.sin(degrees * DEG);
        const dx = point.x - pivot.x;
        const dy = point.y - pivot.y;
        const dz = point.z - pivot.z;
        const along = dx * direction.x + dz * direction.z;
        const sideX = dx - along * direction.x;
        const sideZ = dz - along * direction.z;
        const newAlong = along * cos + dy * sin;
        const newY = -along * sin + dy * cos;
        return {
            x: pivot.x + sideX + direction.x * newAlong,
            y: pivot.y + newY,
            z: pivot.z + sideZ + direction.z * newAlong,
        };
    }

    /** Distance from the pivot to the centre of the farthest block. */
    reach(blocks: Vector3[]): number {
        const { pivot } = this;
        return Math.max(...blocks.map((b) => Math.hypot(b.x + 0.5 - pivot.x, b.y + 0.5 - pivot.y, b.z + 0.5 - pivot.z)));
    }

    /** The angle, in whole degrees, at which the leading face of any of `blocks` first enters an obstacle. */
    stopAngle(blocks: Vector3[], isObstacle: (location: Vector3) => boolean): number {
        const known = new Map<string, boolean>();
        const blocked = (point: Vector3): boolean => {
            const cell = { x: Math.floor(point.x), y: Math.floor(point.y), z: Math.floor(point.z) };
            const key = Hinge.key(cell);
            if (!known.has(key)) {
                known.set(key, isObstacle(cell));
            }
            return known.get(key)!;
        };

        const centres = blocks.map((b) => ({ x: b.x + 0.5, y: b.y + 0.5, z: b.z + 0.5 }));
        for (let angle = 1; angle <= Hinge.MAX_ANGLE; angle++) {
            const lead = this.leadingFaceOffset(angle);
            for (const centre of centres) {
                const p = this.rotate(centre, angle);
                if (blocked({ x: p.x + lead.x, y: p.y + lead.y, z: p.z + lead.z })) {
                    return angle - 1;
                }
            }
        }
        return Hinge.MAX_ANGLE;
    }

    /** Offset from a block's centre to its face that turns downwards as the tree tips over. */
    private leadingFaceOffset(degrees: number): Vector3 {
        const reach = 0.45;
        const cos = Math.cos(degrees * DEG);
        return { x: this.direction.x * cos * reach, y: -Math.sin(degrees * DEG) * reach, z: this.direction.z * cos * reach };
    }

    private static key(p: Vector3): string {
        return `${p.x},${p.y},${p.z}`;
    }
}
