import type { Vector3 } from "@minecraft/server";

const DEG = Math.PI / 180;

/** A horizontal direction, as a unit vector. */
export class Direction {
    private constructor(
        readonly x: number,
        readonly z: number,
    ) {}

    /** The horizontal direction pointing from `from` to `to`. */
    static away(from: Vector3, to: Vector3): Direction {
        return Direction.of(to.x - from.x, to.z - from.z);
    }

    /** Compass heading in degrees: 0 towards +Z (south), 90 towards +X (east). */
    get heading(): number {
        return Math.atan2(this.x, this.z) / DEG;
    }

    /** Turned clockwise as seen from above, so to the right for positive `degrees`. */
    turned(degrees: number): Direction {
        const heading = (this.heading - degrees) * DEG;
        return new Direction(Math.sin(heading), Math.cos(heading));
    }


    private static of(x: number, z: number): Direction {
        const length = Math.hypot(x, z);
        return length > 1e-9 ? new Direction(x / length, z / length) : new Direction(1, 0);
    }
}
