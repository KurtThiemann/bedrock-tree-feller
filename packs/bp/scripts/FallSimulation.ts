const DEG = Math.PI / 180;

export interface FallStep {
    /** Current angle in degrees. */
    angle: number;
    /** Angular speed in degrees per tick, set on the tick the tree hits the ground. */
    impact?: number;
    settled: boolean;
}

/**
 * A rigid rod hinged at its bottom end, pulled over by gravity, with a damped bounce when it reaches the stop
 * angle. One step per game tick.
 */
export class FallSimulation {
    private angle: number;
    private speed = 0;
    private ticksAtRest = 0;
    private readonly stop: number;
    private readonly acceleration: number;

    /**
     * @param length distance from the hinge to the far end of the tree, in blocks
     * @param stopDegrees angle at which the tree hits something
     * @param gravity in blocks per tick², 0.08 is the gravity of Minecraft entities
     */
    constructor(length: number, stopDegrees: number, gravity = 0.08) {
        // Uniform rod around its end: angular acceleration = (3g / 2L) · sin θ
        this.acceleration = (1.5 * gravity) / Math.max(length, 3);
        this.stop = stopDegrees * DEG;
        this.angle = Math.min(DEG, this.stop);
    }

    get settled(): boolean {
        return this.ticksAtRest >= 3;
    }

    step(): FallStep {
        if (this.settled) {
            return { angle: this.stop / DEG, settled: true };
        }
        this.speed = (this.speed + this.acceleration * Math.sin(this.angle)) * 0.995;
        this.angle += this.speed;

        let impact: number | undefined;
        if (this.angle >= this.stop) {
            this.angle = this.stop;
            if (this.isHardHit()) {
                impact = this.speed / DEG;
                this.speed *= -0.25;
            } else {
                this.speed = 0;
            }
        }
        this.ticksAtRest = this.angle >= this.stop && this.speed === 0 ? this.ticksAtRest + 1 : 0;
        return { angle: this.angle / DEG, impact, settled: this.settled };
    }

    /** A real hit, not just the speed gravity adds in a tick or two while lying on the ground. */
    private isHardHit(): boolean {
        return this.speed > Math.max(0.6 * DEG, 3 * this.acceleration);
    }
}
