import { describe, expect, it, vi } from 'vitest';
import { PhysicsWorld } from '../src/core/physics';
import { Tweens } from '../src/core/tween';
import { angleDelta, Rng } from '../src/core/math';
import { StoryRunner, evaluate, parseScript } from '../src/novel/script';
import { ComboRunner, type Move } from '../src/gameplay/combat';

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

describe('combos', () => {
  const m = (motion: string): Move => ({ motion, time: 0.4, hit: [0.1, 0.2], cancel: 0.25, damage: 1, reach: 1 });
  it('chains after the cancel point and resets when idle', () => {
    const c = new ComboRunner([m('a'), m('b')]); expect(c.tryNext()?.motion).toBe('a'); expect(c.tryNext()).toBeNull();
    c.update(0.15); expect(c.active).toBe(true); c.update(0.15); expect(c.tryNext()?.motion).toBe('b'); c.update(0.5); c.update(0.5); expect(c.tryNext()?.motion).toBe('a');
  });
});

describe('stories', () => {
  it('evaluates conditions', () => {
    const v = { a: 3, name: 'Ren', ok: true };
    for (const [s, r] of [['a >= 3 and ok', true], ['not ok or a == 2', false], ['(a + 1) * 2', 8], ['name == "Ren"', true], ['missing', 0], ['-a + 5', 2], ['10 - 2 - 3', 5]] as const) expect(evaluate(s, v)).toBe(r);
    expect(() => evaluate('a >', v)).toThrow(); expect(() => evaluate('a b', v)).toThrow();
  });
  it('explains mistakes with a line number', () => {
    expect(() => parseScript('> hi\njump nowhere')).toThrow('line 2: there is no label "nowhere"'); expect(() => parseScript('danse')).toThrow('line 1: unknown command');
    expect(() => parseScript('choice\n> no options')).toThrow('no options'); expect(() => parseScript('label a\nlabel a')).toThrow('used twice');
  });
  it('fills in variables, hides locked choices and restores snapshots', () => {
    const s = parseScript('label start\nset n = 2\nset n += 3\nshow a happy left\na: I have {n}.\nchoice\n  Yes -> y\n  Secret -> y if n > 9\nlabel y\na (sad): Bye.\nend');
    const r = new StoryRunner(s); expect(r.next()).toEqual({ type: 'say', who: 'a', text: 'I have 5.' }); const snap = r.snapshot();
    expect(r.next()).toEqual({ type: 'choice', options: [{ text: 'Yes', to: 'y' }] }); r.jump('y'); r.next(); expect(r.stage.actors.a.mood).toBe('sad'); expect(r.next().type).toBe('end');
    const q = new StoryRunner(s); q.restore(snap); expect(q.next()).toEqual({ type: 'say', who: 'a', text: 'I have 5.' }); expect(q.vars.n).toBe(5); expect(q.stage.actors.a.mood).toBe('happy');
  });
  it('stops endless loops', () => { expect(() => new StoryRunner(parseScript('label a\njump a')).next()).toThrow('circles'); });
});
