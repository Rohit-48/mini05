import { describe, expect, it, vi } from 'vitest';
import { PhysicsWorld } from '../src/engine/core/physics';
import { Tweens } from '../src/engine/core/tween';
import { angleDelta, Rng } from '../src/engine/core/math';

const run = (w: PhysicsWorld, s: number) => { for (let i = 0; i < s * 60; i++) w.step(1 / 60); };

describe('physics', () => {
  it('lands on the floor and stays', () => {
    const w = new PhysicsWorld(); w.add({ type: 'static', y: -0.5, w: 100, h: 1, d: 100 });
    const b = w.add({ y: 5, w: 1, h: 2 }); run(w, 2);
    expect(b.grounded).toBe(true); expect(b.pos.y).toBeCloseTo(1, 3);
  });
  it('does not pass through thin walls at high speed', () => {
    const w = new PhysicsWorld(); w.gravity = 0; w.add({ type: 'static', x: 10, w: 0.1, h: 4 });
    const b = w.add({ w: 0.5, h: 0.5, d: 0.5 }); b.vel.x = 900; w.step(1 / 60);
    expect(b.pos.x).toBeCloseTo(9.7, 2); expect(b.wallX).toBe(1);
  });
  it('one-way platforms let you up, hold you, and drop you on request', () => {
    const w = new PhysicsWorld(); w.add({ type: 'static', y: 2, w: 6, h: 0.3, oneWay: true }); w.add({ type: 'static', y: -1, w: 20, h: 1 });
    const b = w.add({ y: 0.5, w: 1, h: 1 }); b.vel.y = 16; run(w, 2);
    expect(b.pos.y).toBeCloseTo(2.65, 2); b.dropTimer = 0.25; run(w, 1); expect(b.pos.y).toBeCloseTo(0, 2);
  });
  it('moving platforms carry riders, including downwards', () => {
    const w = new PhysicsWorld(), p = w.add({ type: 'kinematic', w: 4, h: 0.5 }), b = w.add({ y: 0.8, w: 1, h: 1 });
    run(w, 0.2); p.vel.x = 2; p.vel.y = -1; run(w, 1);
    expect(b.pos.x).toBeCloseTo(2, 0); expect(b.pos.y - p.pos.y).toBeCloseTo(0.75, 1); expect(b.grounded).toBe(true);
  });
  it('reports sensors, respects masks and removes bodies', () => {
    const w = new PhysicsWorld(); w.gravity = 0; const hit = vi.fn(), b = w.add({ w: 1, h: 1, layer: 2 }); b.onOverlap = hit;
    const s = w.add({ type: 'static', sensor: true, w: 1, h: 1 }); w.add({ type: 'static', sensor: true, w: 1, h: 1, mask: 1 });
    w.step(1 / 60); expect(hit).toHaveBeenCalledTimes(1); w.remove(s); w.step(1 / 60); expect(hit).toHaveBeenCalledTimes(1);
  });
  it('raycasts to the nearest solid', () => {
    const w = new PhysicsWorld(); w.add({ type: 'static', x: 8, w: 1, h: 1 }); const near = w.add({ type: 'static', x: 4, w: 1, h: 1 }); w.add({ type: 'static', x: 2, w: 1, h: 1, sensor: true });
    const r = w.raycast({ x: 0, y: 0, z: 0 }, { x: 1, y: 0, z: 0 }, 20); expect(r?.body).toBe(near); expect(r?.dist).toBeCloseTo(3.5);
    expect(w.raycast({ x: 0, y: 0, z: 0 }, { x: -1, y: 0, z: 0 }, 20)).toBeNull();
  });
});

describe('tweens and maths', () => {
  it('reaches the end exactly, honours delays and cancels', () => {
    const t = new Tweens(), o = { x: 0, y: 0 }, done = vi.fn(); t.to(o, { x: 10 }, 0.5, { delay: 0.5, done }); const c = t.to(o, { y: 5 }, 1); c.cancel();
    t.update(0.4); expect(o.x).toBe(0); t.update(0.7); expect(o.x).toBe(10); expect(o.y).toBe(0); expect(done).toHaveBeenCalledOnce();
  });
  it('repeats timers', () => { const t = new Tweens(), f = vi.fn(); t.every(0.1, f); for (let i = 0; i < 10; i++) t.update(0.1001); expect(f).toHaveBeenCalledTimes(10); });
  it('turns the short way and repeats seeded numbers', () => { expect(angleDelta(3, -3)).toBeCloseTo(Math.PI * 2 - 6); expect(new Rng(4).next()).toBe(new Rng(4).next()); });
});
