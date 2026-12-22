/**
 * AetherOS Custom Motion & Spring Physics Engine
 * ----------------------------------------------
 * Sub-stepped damped harmonic oscillator (Spring1D) + auto-sleeping
 * requestAnimationFrame scheduler + analytic curve helpers.
 * Designed for 60Hz–144Hz buttery-smooth animations without React re-renders
 * or frame-rate-dependent jitter.
 */

export interface SpringConfig {
  stiffness: number;
  damping: number;
  mass?: number;
  precision?: number;
}

export const SPRING_PRESETS = {
  /** Snappy macOS Dock magnification & hover physics */
  dock: { stiffness: 360, damping: 28, mass: 0.9, precision: 0.04 } as SpringConfig,
  /** Smooth macOS window open / snap / maximize bounds */
  window: { stiffness: 300, damping: 29, mass: 1.0, precision: 0.08 } as SpringConfig,
  /** Playful elastic Dock launch bounce */
  bounce: { stiffness: 260, damping: 14, mass: 1.0, precision: 0.05 } as SpringConfig,
  /** Gentle UI popover / sheet spring */
  gentle: { stiffness: 220, damping: 26, mass: 1.0, precision: 0.05 } as SpringConfig,
};

const MAX_FRAME_DT = 0.05; // Clamp 50ms to prevent explosions after tab sleep
const FIXED_SUBSTEP = 1 / 240; // 240Hz physics integration for unconditional stability

export class Spring1D {
  value: number;
  target: number;
  velocity: number;
  stiffness: number;
  damping: number;
  mass: number;
  precision: number;

  constructor(initial: number, config: SpringConfig = SPRING_PRESETS.window) {
    this.value = initial;
    this.target = initial;
    this.velocity = 0;
    this.stiffness = config.stiffness;
    this.damping = config.damping;
    this.mass = config.mass ?? 1;
    this.precision = config.precision ?? 0.05;
  }

  setTarget(nextTarget: number) {
    this.target = nextTarget;
  }

  snap(nextValue: number) {
    this.value = nextValue;
    this.target = nextValue;
    this.velocity = 0;
  }

  impulse(deltaVelocity: number) {
    this.velocity += deltaVelocity;
  }

  isSettled(): boolean {
    return (
      Math.abs(this.target - this.value) <= this.precision &&
      Math.abs(this.velocity) <= this.precision * 2
    );
  }

  /**
   * Advances spring by `dtSeconds` using fixed sub-stepped semi-implicit Euler.
   * Returns `true` if still moving, `false` once settled at target.
   */
  step(dtSeconds: number): boolean {
    if (this.isSettled()) {
      this.value = this.target;
      this.velocity = 0;
      return false;
    }

    let remaining = Math.min(Math.max(dtSeconds, 0), MAX_FRAME_DT);
    const invMass = 1 / this.mass;

    while (remaining > 0) {
      const h = Math.min(remaining, FIXED_SUBSTEP);
      const force = -this.stiffness * (this.value - this.target) - this.damping * this.velocity;
      const accel = force * invMass;
      this.velocity += accel * h;
      this.value += this.velocity * h;
      remaining -= h;
    }

    if (this.isSettled()) {
      this.value = this.target;
      this.velocity = 0;
      return false;
    }
    return true;
  }
}

type FrameCallback = (dtSeconds: number, nowMs: number) => boolean;

/**
 * Shared auto-sleeping requestAnimationFrame loop.
 * Subscribers return `true` to stay active or `false` when settled.
 */
class MotionScheduler {
  private subscribers = new Set<FrameCallback>();
  private rafId: number | null = null;
  private lastTime = 0;

  subscribe(cb: FrameCallback): () => void {
    this.subscribers.add(cb);
    this.wake();
    return () => {
      this.subscribers.delete(cb);
    };
  }

  wake() {
    if (this.rafId !== null || this.subscribers.size === 0) return;
    this.lastTime = performance.now();
    this.rafId = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.rafId = null;
    const dt = Math.min(MAX_FRAME_DT, Math.max(0.001, (now - this.lastTime) / 1000));
    this.lastTime = now;

    let anyActive = false;
    for (const cb of this.subscribers) {
      if (cb(dt, now)) {
        anyActive = true;
      }
    }

    if (anyActive && this.subscribers.size > 0) {
      this.rafId = requestAnimationFrame(this.tick);
    }
  };
}

export const motionScheduler = new MotionScheduler();

/** Smooth C2-continuous quintic S-curve (0 -> 1 with zero 1st & 2nd derivatives at ends) */
export function smootherstep(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t * t * (t * (t * 6 - 15) + 10);
}

/** Smooth cosine S-curve used for macOS Genie funnel edges */
export function cosineSCurve(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return 0.5 - 0.5 * Math.cos(Math.PI * t);
}

/** Apple-like easeInOutQuintic for silky acceleration & deceleration */
export function easeInOutQuint(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t < 0.5 ? 16 * t * t * t * t * t : 1 - Math.pow(-2 * t + 2, 5) / 2;
}

export function easeInOutCubic(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

export function easeInQuad(x: number): number {
  const t = Math.max(0, Math.min(1, x));
  return t * t;
}
