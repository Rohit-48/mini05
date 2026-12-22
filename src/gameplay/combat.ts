import type * as THREE from 'three';
import { Component, type Entity } from '../core/entity';
import { angleDelta } from '../core/math';

export interface Hit { damage: number; from: THREE.Vector3; knockback?: number; launch?: number; stun?: number; source?: Entity; heavy?: boolean }

/** Health with invulnerability time and callbacks. */
export class Health extends Component {
  hp: number;
  invulnerable = 0;
  onHit?: (hit: Hit) => void;
  onDeath?: (hit: Hit) => void;
  /** Return true to cancel a hit: blocks, parries, perfect dodges. */
  onIncoming?: (hit: Hit) => boolean;
  constructor(public max: number, private grace = 0) { super(); this.hp = max; }
  get dead() { return this.hp <= 0; }
  override update(dt: number) { this.invulnerable = Math.max(0, this.invulnerable - dt); }
  take(hit: Hit): boolean {
    if (this.dead || this.onIncoming?.(hit) || this.invulnerable > 0) return false;
    this.hp = Math.max(0, this.hp - hit.damage);
    this.invulnerable = this.grace;
    this.onHit?.(hit);
    if (this.dead) this.onDeath?.(hit);
    return true;
  }
  heal(n: number) { if (!this.dead) this.hp = Math.min(this.max, this.hp + n); }
}

/** Hit every living target inside a cone. Returns those that took damage. `already` prevents repeat hits in one swing. */
export function strike(targets: Entity[], origin: THREE.Vector3, yaw: number, o: { reach: number; arc?: number; height?: number }, hit: Omit<Hit, 'from'>, already = new Set<Entity>()): Entity[] {
  return targets.filter((t) => {
    const h = t.get(Health);
    if (!h || h.dead || already.has(t)) return false;
    const p = t.pos, dx = p.x - origin.x, dz = p.z - origin.z, r = t.body ? Math.max(t.body.half.x, t.body.half.z) : 0.3, d = Math.hypot(dx, dz);
    if (d - r > o.reach || Math.abs(p.y - origin.y) > (o.height ?? 1.6)) return false;
    if (d > r + 0.4 && Math.abs(angleDelta(yaw, Math.atan2(dx, dz))) > (o.arc ?? 2) / 2) return false;
    already.add(t);
    return h.take({ ...hit, from: origin.clone() });
  });
}

export interface Move {
  motion: string;
  /** Seconds: total length, when the hit starts and ends, and when the next move may begin. */
  time: number; hit: [number, number]; cancel: number;
  damage: number; reach: number; arc?: number; knockback?: number; launch?: number;
  /** Forward speed at the start of the move. */
  lunge?: number; heavy?: boolean;
}

/** Steps through a list of attacks. It knows nothing about graphics, so any game can use it. */
export class ComboRunner {
  move: Move | null = null;
  t = 0;
  index = -1;
  hitSet = new Set<Entity>();
  private idle = 0;
  constructor(public moves: Move[],
    /** How long after a move ends the chain can still continue. */
    private window = 0.35) {}
  get canAct() { return !this.move || this.t >= this.move.cancel; }
  /** True during the frames that deal damage. */
  get active() { return !!this.move && this.t >= this.move.hit[0] && this.t <= this.move.hit[1]; }
  tryNext(): Move | null {
    if (!this.canAct) return null;
    this.index = (this.index + 1) % this.moves.length;
    return this.begin(this.moves[this.index]);
  }
  begin(m: Move): Move { this.move = m; this.t = 0; this.idle = 0; this.hitSet = new Set(); return m; }
  cancel() { this.move = null; this.index = -1; }
  update(dt: number) {
    if (this.move) { this.t += dt; if (this.t >= this.move.time) { this.move = null; this.idle = 0; } }
    else if (this.index >= 0 && (this.idle += dt) > this.window) this.index = -1;
  }
}
