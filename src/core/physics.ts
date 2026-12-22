export interface Vec3 { x: number; y: number; z: number }

export interface BodyOptions {
  x?: number; y?: number; z?: number;
  /** Full size of the box. */
  w: number; h: number; d?: number;
  /** static: never moves. kinematic: you set the velocity, nothing pushes it. dynamic: gravity and collisions. */
  type?: 'static' | 'kinematic' | 'dynamic';
  /** Reports overlaps but blocks nothing. */
  sensor?: boolean;
  /** Only solid when landed on from above. */
  oneWay?: boolean;
  gravity?: number;
  /** Bit flags: which group this is in, and which groups it interacts with. */
  layer?: number; mask?: number;
  /** Dynamic bodies that gently push each other apart (crowds of characters). */
  soft?: boolean;
  owner?: unknown;
}

/** An axis-aligned box. `pos` is its centre. */
export class Body {
  pos: Vec3; prev: Vec3; vel: Vec3 = { x: 0, y: 0, z: 0 };
  half: Vec3;
  type: 'static' | 'kinematic' | 'dynamic';
  sensor: boolean; oneWay: boolean; gravity: number; layer: number; mask: number; soft: boolean;
  owner: unknown;
  alive = true;
  /** What this body touched during the last step. */
  grounded = false; ceiling = false;
  /** -1 or 1 when a wall blocked movement on that side, else 0. */
  wallX = 0; wallZ = 0;
  /** Ignore one-way platforms until this runs out (drop-through). */
  dropTimer = 0;
  ground: Body | null = null;
  /** Called every step while overlapping, if either body is a sensor. */
  onOverlap?: (other: Body) => void;

  constructor(o: BodyOptions) {
    this.pos = { x: o.x ?? 0, y: o.y ?? 0, z: o.z ?? 0 };
    this.prev = { ...this.pos };
    this.half = { x: o.w / 2, y: o.h / 2, z: (o.d ?? 1) / 2 };
    this.type = o.type ?? 'dynamic';
    this.sensor = !!o.sensor; this.oneWay = !!o.oneWay; this.soft = !!o.soft;
    this.gravity = o.gravity ?? 1; this.layer = o.layer ?? 1; this.mask = o.mask ?? ~0;
    this.owner = o.owner;
  }
  get feet() { return this.pos.y - this.half.y; }
  /** Move without sweeping or interpolating. */
  teleport(x: number, y: number, z = this.pos.z) {
    Object.assign(this.pos, { x, y, z }); Object.assign(this.prev, this.pos);
  }
}

const AXES = ['x', 'y', 'z'] as const;
const EPS = 1e-4;
const CELL = 4;

const overlaps = (a: Body, b: Body) =>
  Math.abs(a.pos.x - b.pos.x) < a.half.x + b.half.x - EPS &&
  Math.abs(a.pos.y - b.pos.y) < a.half.y + b.half.y - EPS &&
  Math.abs(a.pos.z - b.pos.z) < a.half.z + b.half.z - EPS;
const interacts = (a: Body, b: Body) => (a.mask & b.layer) !== 0 && (b.mask & a.layer) !== 0;

/**
 * Box physics for characters, platforms and projectiles. The same world serves 2D (leave z at 0) and 3D.
 * It has no rotation, joints or stacking: use a library such as Rapier if a game is about those.
 */
export class PhysicsWorld {
  gravity = -30;
  bodies: Body[] = [];
  private grid = new Map<string, Body[]>();
  private big: Body[] = [];

  add(o: BodyOptions | Body): Body {
    const b = o instanceof Body ? o : new Body(o);
    b.alive = true;
    this.bodies.push(b);
    if (b.type === 'static') this.index(b);
    return b;
  }
  remove(b: Body) {
    b.alive = false;
    this.bodies = this.bodies.filter((x) => x !== b);
    if (b.type === 'static') {
      this.big = this.big.filter((x) => x !== b);
      for (const [k, l] of this.grid) if (l.includes(b)) this.grid.set(k, l.filter((x) => x !== b));
    }
  }
  private cells(min: Vec3, max: Vec3): string[] | null {
    const lo = AXES.map((a) => Math.floor(min[a] / CELL)), hi = AXES.map((a) => Math.floor(max[a] / CELL));
    if ((hi[0] - lo[0] + 1) * (hi[1] - lo[1] + 1) * (hi[2] - lo[2] + 1) > 128) return null;
    const out: string[] = [];
    for (let x = lo[0]; x <= hi[0]; x++) for (let y = lo[1]; y <= hi[1]; y++) for (let z = lo[2]; z <= hi[2]; z++) out.push(`${x},${y},${z}`);
    return out;
  }
  private bounds(b: Body, pad = 0) {
    const min = { x: b.pos.x - b.half.x - pad, y: b.pos.y - b.half.y - pad, z: b.pos.z - b.half.z - pad };
    const max = { x: b.pos.x + b.half.x + pad, y: b.pos.y + b.half.y + pad, z: b.pos.z + b.half.z + pad };
    return [min, max] as const;
  }
  private index(b: Body) {
    const keys = this.cells(...this.bounds(b));
    if (!keys) { this.big.push(b); return; }
    for (const k of keys) { const l = this.grid.get(k); if (l) l.push(b); else this.grid.set(k, [b]); }
  }
  /** Static bodies near a body. */
  private near(b: Body, pad: number): Body[] {
    const keys = this.cells(...this.bounds(b, pad));
    if (!keys) return this.bodies.filter((x) => x.type === 'static');
    const set = new Set<Body>(this.big);
    for (const k of keys) for (const s of this.grid.get(k) ?? []) set.add(s);
    return [...set];
  }

  step(dt: number) {
    const moving = this.bodies.filter((b) => b.type !== 'static');
    const platforms = moving.filter((b) => b.type === 'kinematic');
    for (const b of moving) Object.assign(b.prev, b.pos);
    for (const p of platforms) for (const a of AXES) p.pos[a] += p.vel[a] * dt;

    for (const b of moving) if (b.type === 'dynamic') this.moveDynamic(b, platforms, dt);

    const soft = moving.filter((b) => b.soft && b.type === 'dynamic');
    for (let i = 0; i < soft.length; i++) for (let j = i + 1; j < soft.length; j++) this.separate(soft[i], soft[j], dt);

    // Overlap events involve at least one moving body.
    const listeners = this.bodies.filter((b) => b.onOverlap);
    for (const a of listeners) {
      const others = a.type === 'static' ? moving : [...moving, ...this.near(a, 0)];
      for (const b of others) {
        if (!a.alive) break;
        if (a === b || !b.alive || !(a.sensor || b.sensor) || !interacts(a, b) || !overlaps(a, b)) continue;
        a.onOverlap!(b);
      }
    }
  }

  private moveDynamic(b: Body, platforms: Body[], dt: number) {
    b.dropTimer = Math.max(0, b.dropTimer - dt);
    b.vel.y += this.gravity * b.gravity * dt;
    const carry = b.ground?.alive && b.ground.type === 'kinematic' ? b.ground.vel : null;
    const move = { x: b.vel.x * dt, y: b.vel.y * dt, z: b.vel.z * dt };
    if (carry) { move.x += carry.x * dt; move.z += carry.z * dt; if (b.vel.y <= 0) move.y += carry.y * dt; }
    b.grounded = b.ceiling = false; b.wallX = b.wallZ = 0; b.ground = null;

    const reach = Math.max(Math.abs(move.x), Math.abs(move.y), Math.abs(move.z));
    const solids = b.sensor ? [] : [...this.near(b, reach + 0.1), ...platforms].filter((s) => !s.sensor && interacts(b, s));
    // Split fast moves so a body never skips through something thinner than itself.
    const n = Math.max(1, Math.ceil(reach / Math.max(0.05, Math.min(b.half.x, b.half.y, b.half.z))));
    for (let i = 0; i < n; i++) for (const a of ['x', 'z', 'y'] as const) {
      if (move[a] === 0 && a !== 'y') continue;
      const before = b.pos[a];
      b.pos[a] += move[a] / n;
      for (const s of solids) {
        if (!overlaps(b, s)) continue;
        if (s.oneWay) {
          const top = s.pos.y + s.half.y;
          const wasAbove = a === 'y' && before - b.half.y >= Math.min(top, s.prev.y + s.half.y) - 0.02;
          if (!wasAbove || move.y > 0 || b.dropTimer > 0) continue;
        }
        const dir = a === 'y' && move.y === 0 ? (b.pos.y >= s.pos.y ? -1 : 1) : Math.sign(move[a]) || -1;
        b.pos[a] = s.pos[a] - dir * (s.half[a] + b.half[a]);
        if (a === 'y') {
          if (dir < 0) { b.grounded = true; b.ground = s; } else b.ceiling = true;
          b.vel.y = 0; move.y = 0;
        } else {
          if (a === 'x') b.wallX = dir; else b.wallZ = dir;
          b.vel[a] = 0; move[a] = 0;
        }
      }
    }
  }

  private separate(a: Body, b: Body, dt: number) {
    if (!interacts(a, b) || !overlaps(a, b)) return;
    let dx = a.pos.x - b.pos.x, dz = a.pos.z - b.pos.z;
    if (Math.abs(dx) + Math.abs(dz) < EPS) { dx = 0.01; dz = 0.003; }
    const l = Math.hypot(dx, dz), push = 3 * dt;
    dx = (dx / l) * push; dz = (dz / l) * push;
    for (const [body, s] of [[a, 1], [b, -1]] as const) {
      const x = body.pos.x, z = body.pos.z;
      body.pos.x += dx * s; body.pos.z += dz * s;
      if (this.near(body, 0).some((o) => !o.sensor && !o.oneWay && interacts(body, o) && overlaps(body, o))) { body.pos.x = x; body.pos.z = z; }
    }
  }

  /** All living bodies touching a box. */
  query(center: Vec3, w: number, h: number, d = 1, mask = ~0): Body[] {
    const probe = new Body({ ...center, w, h, d });
    return this.bodies.filter((b) => (b.layer & mask) !== 0 && overlaps(probe, b));
  }
  /** Nearest solid hit along a ray. `dir` must be normalised. */
  raycast(from: Vec3, dir: Vec3, max: number, mask = ~0): { body: Body; dist: number } | null {
    let best: { body: Body; dist: number } | null = null;
    for (const b of this.bodies) {
      if (b.sensor || !(b.layer & mask)) continue;
      let t0 = 0, t1 = best?.dist ?? max;
      for (const a of AXES) {
        const lo = b.pos[a] - b.half[a] - from[a], hi = b.pos[a] + b.half[a] - from[a];
        if (Math.abs(dir[a]) < 1e-9) { if (lo > 0 || hi < 0) t1 = -1; continue; }
        const [n, f] = dir[a] > 0 ? [lo / dir[a], hi / dir[a]] : [hi / dir[a], lo / dir[a]];
        t0 = Math.max(t0, n); t1 = Math.min(t1, f);
      }
      if (t0 <= t1) best = { body: b, dist: t0 };
    }
    return best;
  }
}
