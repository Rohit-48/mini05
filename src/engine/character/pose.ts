import * as THREE from 'three';
import { ease, lerp, type Ease } from '../core/math';

export type JointName = 'hips' | 'spine' | 'chest' | 'head' | 'armL' | 'armR' | 'elbowL' | 'elbowR' | 'handR' | 'legL' | 'legR' | 'kneeL' | 'kneeR';
/** Any skeleton whose joints rest in a T-pose facing +Z can use these poses, VRM avatars included. */
export interface Rig { joints: Partial<Record<JointName, THREE.Object3D>>; hipsHeight: number; /** VRM 0.x models face the other way. */ flipped?: boolean }

/**
 * A pose in body terms, in radians. Anything left out is relaxed.
 * arm: [raise forward, sweep inward, lift to the side]; leg: [swing forward, open outward]; elbow and knee: bend.
 */
export interface Pose {
  hips?: [number, number, number]; spine?: [number, number, number]; chest?: [number, number, number]; head?: [number, number, number];
  armL?: [number, number, number]; armR?: [number, number, number]; elbowL?: number; elbowR?: number;
  legL?: [number, number]; legR?: [number, number]; kneeL?: number; kneeR?: number;
  /** Raise or lower the hips, as a fraction of leg length. */
  lift?: number;
  /** 0: weapon points across the arm. 1.4: in line with the arm. */
  wrist?: number;
}
const CH = { hips: 0, spine: 3, chest: 6, head: 9, armL: 12, armR: 15, elbowL: 18, elbowR: 19, legL: 20, legR: 22, kneeL: 24, kneeR: 25, lift: 26, wrist: 27 } as const;
const SIZE = 28;
const rest: Pose = { armL: [0, 0, 0.18], armR: [0, 0, 0.18], elbowL: 0.2, elbowR: 0.2, wrist: 0.9 };

function pack(p: Pose, out = new Float32Array(SIZE)) {
  const q = { ...rest, ...p };
  out.fill(0);
  for (const k in CH) {
    const v = q[k as keyof Pose], at = CH[k as keyof typeof CH];
    if (typeof v === 'number') out[at] = v; else if (v) out.set(v, at);
  }
  return out;
}

export interface Motion {
  /** Keyframes as [time in seconds, pose]. */
  keys?: [number, Pose][];
  /** Or a function of time and movement speed, for looping motions. */
  cycle?: (t: number, speed: number) => Pose;
  loop?: boolean; ease?: Ease;
  /** How quickly the body reaches the pose. Low is floaty, high is snappy. */
  snap?: number;
}

const S = Math.sin, PI = Math.PI;
export const motions: Record<string, Motion> = {
  idle: { snap: 10, cycle: (t) => ({ hips: [0, -0.18, 0], spine: [0.04 + S(t * 2) * 0.015, 0.1, 0], chest: [-0.03 + S(t * 2) * 0.02, 0.05, 0], head: [S(t * 2 - 0.6) * 0.02, 0.05, 0], armL: [-0.05, 0, 0.24 + S(t * 2) * 0.02], armR: [0.05, 0, 0.3 + S(t * 2) * 0.02], elbowL: 0.35, elbowR: 0.3, legL: [0.12, 0.08], legR: [-0.06, 0.12], kneeL: 0.12, kneeR: 0.06, lift: -0.015 + S(t * 2) * 0.004, wrist: 1.1 }) },
  ready: { snap: 12, cycle: (t) => ({ hips: [0.05, -0.5, 0], spine: [0.16, 0.2, 0], chest: [0.05, 0.2, 0], head: [-0.12, 0.2, 0], armL: [0.7, 0.2, 0.3], armR: [0.5, 0, 0.35], elbowL: 1.1, elbowR: 0.9 + S(t * 2.4) * 0.04, legL: [0.6, 0.1], legR: [-0.45, 0.15], kneeL: 0.65, kneeR: 0.5, lift: -0.09 + S(t * 2.4) * 0.008, wrist: 0.75 }) },
  run: { snap: 22, cycle: (t, v) => {
    const p = t * (6 + v * 1.0), a = S(p), k = Math.min(1, v / 5), knee = (x: number) => 0.25 + Math.max(0, S(x)) * 1.5 * k;
    return { hips: [0.1 * k, a * 0.14, 0], spine: [0.2 * k, -a * 0.12, 0], chest: [0.06, -a * 0.2, 0], head: [-0.2 * k, a * 0.12, 0], armL: [-a * 0.95 * k, 0, 0.26], armR: [a * 0.8 * k - 0.15, 0, 0.34], elbowL: 1.35 * k + 0.15, elbowR: 1.0 * k + 0.15, legL: [a * 1.0 * k + 0.12, 0], legR: [-a * 1.0 * k + 0.12, 0], kneeL: knee(p + PI * 0.62 + PI), kneeR: knee(p + PI * 0.62), lift: Math.abs(Math.cos(p)) * 0.07 * k - 0.04, wrist: 0.7 };
  } },
  jump: { snap: 20, keys: [[0, { spine: [0.1, 0, 0], head: [-0.15, 0, 0], armL: [-0.5, 0, 0.9], armR: [-0.4, 0, 0.8], elbowL: 0.6, elbowR: 0.6, legL: [1.1, 0], legR: [0.05, 0], kneeL: 1.5, kneeR: 0.7 }]] },
  fall: { snap: 9, cycle: (t) => ({ spine: [0.12, 0, 0], head: [0.1, 0, 0], armL: [0, 0, 1.35 + S(t * 14) * 0.08], armR: [0, 0, 1.25 + S(t * 14 + 1) * 0.08], elbowL: 0.4, elbowR: 0.4, legL: [0.55, 0.06], legR: [-0.2, 0.06], kneeL: 0.9, kneeR: 0.6 }) },
  dash: { snap: 34, keys: [[0, { hips: [0.35, 0, 0], spine: [0.4, 0, 0], chest: [0.1, 0, 0], head: [-0.6, 0, 0], armL: [-1.1, 0, 0.3], armR: [-1.2, 0, 0.35], elbowL: 0.15, elbowR: 0.15, legL: [1.0, 0], legR: [-0.6, 0], kneeL: 1.2, kneeR: 0.35, lift: -0.18, wrist: 1.2 }]] },
  // Right to left, left to right, then an overhead finisher.
  slash1: { snap: 40, ease: ease.outCubic, keys: [
    [0, { hips: [0.1, -0.7, 0], spine: [0.1, -0.5, 0], chest: [0, -0.4, 0], head: [0, 0.9, 0], armR: [0, -0.7, 1.35], armL: [0.6, 0.4, 0.4], elbowR: 0.5, elbowL: 1, legL: [0.5, 0.1], legR: [-0.5, 0.1], kneeL: 0.6, kneeR: 0.5, lift: -0.08, wrist: 1.0 }],
    [0.07, { hips: [0.1, -0.5, 0], spine: [0.1, -0.3, 0], chest: [0, -0.3, 0], head: [0, 0.8, 0], armR: [0, -0.3, 1.4], armL: [0.6, 0.4, 0.4], elbowR: 0.2, elbowL: 1, legL: [0.7, 0.1], legR: [-0.6, 0.1], kneeL: 0.7, kneeR: 0.4, lift: -0.1, wrist: 1.3 }],
    [0.18, { hips: [0.15, 0.4, 0], spine: [0.2, 0.4, 0], chest: [0, 0.4, 0], head: [-0.1, -0.7, 0], armR: [0, 1.9, 1.2], armL: [-0.6, 0, 0.7], elbowR: 0.15, elbowL: 0.8, legL: [0.9, 0.1], legR: [-0.7, 0.1], kneeL: 0.9, kneeR: 0.3, lift: -0.13, wrist: 1.45 }]] },
  slash2: { snap: 40, ease: ease.outCubic, keys: [
    [0, { hips: [0.1, 0.5, 0], spine: [0.15, 0.5, 0], chest: [0, 0.4, 0], head: [0, -0.8, 0], armR: [0, 2.1, 1.1], armL: [-0.4, 0, 0.6], elbowR: 0.7, elbowL: 0.7, legL: [-0.4, 0.1], legR: [0.6, 0.1], kneeL: 0.4, kneeR: 0.7, lift: -0.1, wrist: 1.2 }],
    [0.16, { hips: [0.1, -0.6, 0], spine: [0.1, -0.5, 0], chest: [-0.1, -0.4, 0], head: [0, 0.9, 0], armR: [0, -0.8, 1.6], armL: [0.7, 0.3, 0.5], elbowR: 0.1, elbowL: 0.9, legL: [-0.7, 0.1], legR: [0.85, 0.1], kneeL: 0.3, kneeR: 0.85, lift: -0.13, wrist: 1.45 }]] },
  slash3: { snap: 42, ease: ease.inQuad, keys: [
    [0, { spine: [-0.3, -0.1, 0], chest: [-0.25, -0.1, 0], head: [0.3, 0, 0], armR: [2.9, 0, 0.1], armL: [2.6, 0, 0.1], elbowR: 0.8, elbowL: 0.9, legL: [0.6, 0], legR: [-0.3, 0], kneeL: 0.9, kneeR: 0.4, lift: 0.05, wrist: 0.7 }],
    [0.14, { spine: [-0.35, -0.1, 0], chest: [-0.3, -0.1, 0], head: [0.35, 0, 0], armR: [3.0, 0, 0.1], armL: [2.7, 0, 0.1], elbowR: 0.6, elbowL: 0.7, legL: [0.7, 0], legR: [-0.3, 0], kneeL: 0.9, kneeR: 0.4, lift: 0.06, wrist: 0.8 }],
    [0.22, { hips: [0.3, 0, 0], spine: [0.5, 0.1, 0], chest: [0.3, 0.1, 0], head: [-0.5, 0, 0], armR: [0.75, 0, 0.1], armL: [0.7, 0, 0.1], elbowR: 0.1, elbowL: 0.2, legL: [1.1, 0], legR: [-0.8, 0], kneeL: 1.3, kneeR: 0.5, lift: -0.25, wrist: 1.35 }]] },
  spin: { snap: 40, ease: ease.linear, keys: [
    [0, { hips: [0, -0.8, 0], spine: [0.2, -0.4, 0], armR: [0, -0.6, 1.5], armL: [0, -0.5, 1.4], legL: [0.4, 0.3], legR: [-0.3, 0.3], kneeL: 0.8, kneeR: 0.6, lift: -0.15, wrist: 1.45 }],
    [0.3, { hips: [0, 5.5, 0], spine: [0.1, 0.2, 0], armR: [0, 0.2, 1.6], armL: [0, -0.4, 1.4], legL: [0.4, 0.3], legR: [-0.3, 0.3], kneeL: 0.5, kneeR: 0.4, lift: -0.1, wrist: 1.45 }]] },
  cast: { snap: 16, keys: [[0, { hips: [0, -0.3, 0], spine: [-0.15, 0, 0], head: [-0.1, 0.2, 0], armL: [1.5, 0.2, 0.2], armR: [-0.4, 0, 0.6], elbowL: 0.1, elbowR: 0.9, legL: [0.4, 0.1], legR: [-0.4, 0.1], kneeL: 0.4, kneeR: 0.4, lift: -0.06 }]] },
  windup: { snap: 9, keys: [[0, { hips: [0, -0.5, 0], spine: [-0.25, -0.3, 0], chest: [-0.2, -0.2, 0], head: [0.25, 0.4, 0], armR: [2.6, 0, 0.5], armL: [0.9, 0, 0.4], elbowR: 1.0, elbowL: 0.7, legL: [0.45, 0.1], legR: [-0.35, 0.15], kneeL: 0.5, kneeR: 0.5, lift: -0.06, wrist: 0.6 }]] },
  hurt: { snap: 36, keys: [[0, { hips: [-0.2, 0.2, 0], spine: [-0.35, 0.2, 0], chest: [-0.2, 0, 0], head: [0.4, 0.2, 0.1], armL: [0.4, 0, 1.0], armR: [0.3, 0, 1.1], elbowL: 0.9, elbowR: 0.8, legL: [0.35, 0.1], legR: [-0.2, 0.1], kneeL: 0.5, kneeR: 0.3, lift: -0.05 }]] },
  down: { snap: 7, keys: [[0, { hips: [-1.5, 0, 0], spine: [0.05, 0, 0], head: [-0.1, 0.4, 0], armL: [0, 0, 1.2], armR: [0, 0, 1.0], elbowL: 0.5, elbowR: 0.3, legL: [0.15, 0.2], legR: [0, 0.15], kneeL: 0.5, kneeR: 0.1, lift: -0.86 }]] },
  victory: { snap: 9, cycle: (t) => ({ hips: [0, 0.2, 0], spine: [-0.06, 0, 0], head: [-0.05, 0, 0.08], armR: [2.7 + S(t * 3) * 0.05, 0, 0.35], armL: [0.2, 0.2, 0.55], elbowR: 0.2, elbowL: 1.9, legL: [0.05, 0.12], legR: [0, 0.05], wrist: 1.1 }) },
};

/** Drives a rig from named motions. Changing motion blends by itself. */
export class PoseAnimator {
  private cur = pack({}); private goal = new Float32Array(SIZE); private a = new Float32Array(SIZE); private b = new Float32Array(SIZE);
  private t = 0; name = 'idle';
  /** Movement speed in units per second, used by looping motions. */
  speed = 0;
  /** Playback rate. */
  rate = 1;
  motions: Record<string, Motion> = { ...motions };
  constructor(private rig: Rig) {}

  play(name: string, restart = false) {
    if (!this.motions[name]) throw new Error(`Unknown motion "${name}". Available: ${Object.keys(this.motions).join(', ')}`);
    if (name === this.name && !restart) return;
    // A full turn leaves the hips rotated by 2π: drop it so blending takes the short way.
    this.cur[1] = Math.atan2(Math.sin(this.cur[1]), Math.cos(this.cur[1]));
    this.name = name; this.t = 0;
  }
  update(dt: number) {
    this.t += dt * this.rate;
    const m = this.motions[this.name];
    if (m.cycle) pack(m.cycle(this.t, this.speed), this.goal);
    else if (m.keys) {
      const end = m.keys[m.keys.length - 1][0], t = m.loop && end > 0 ? this.t % end : this.t;
      let i = m.keys.findIndex((k) => k[0] > t);
      if (i === -1) i = m.keys.length;
      const from = m.keys[Math.max(0, i - 1)], to = m.keys[Math.min(m.keys.length - 1, i)];
      const k = to[0] > from[0] ? (m.ease ?? ease.inOut)(Math.min(1, (t - from[0]) / (to[0] - from[0]))) : 1;
      pack(from[1], this.a); pack(to[1], this.b);
      for (let c = 0; c < SIZE; c++) this.goal[c] = lerp(this.a[c], this.b[c], k);
    }
    const k = 1 - Math.exp(-(m.snap ?? 14) * dt * this.rate);
    for (let c = 0; c < SIZE; c++) this.cur[c] += (this.goal[c] - this.cur[c]) * k;
    this.apply();
  }
  private apply() {
    const c = this.cur, j = this.rig.joints, f = this.rig.flipped ? -1 : 1;
    const set = (n: JointName, x: number, y: number, z: number) => j[n]?.rotation.set(x * f, y, z * f);
    for (const n of ['hips', 'spine', 'chest', 'head'] as const) set(n, c[CH[n]], c[CH[n] + 1], c[CH[n] + 2]);
    set('armL', -c[12], -c[13], c[14] - PI / 2); set('armR', -c[15], c[16], PI / 2 - c[17]);
    set('elbowL', 0, -c[18], 0); set('elbowR', 0, c[19], 0);
    set('legL', -c[20], 0, c[21]); set('legR', -c[22], 0, -c[23]);
    set('kneeL', c[24], 0, 0); set('kneeR', c[25], 0, 0);
    set('handR', 0, -c[27], 0);
    if (j.hips) j.hips.position.y = this.rig.hipsHeight * (1 + c[26]);
  }
}
