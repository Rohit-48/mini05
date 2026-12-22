import { ease, type Ease } from './math';

interface Job { t: number; delay: number; dur: number; step: (k: number) => void; done?: () => void; repeat?: boolean; dead?: boolean }
export interface Handle { cancel(): void }

/** Tweens and timers that follow game time: they pause and slow down with the scene. */
export class Tweens {
  private jobs: Job[] = [];

  /** Animate numeric properties: `tweens.to(mesh.position, { y: 3 }, 0.5)`. */
  to<T extends object>(target: T, props: { [K in keyof T]?: number }, dur: number,
    opts: { ease?: Ease; delay?: number; done?: () => void } = {}): Handle {
    const obj = target as Record<string, number>;
    const end = props as Record<string, number>;
    let from: Record<string, number> | null = null;
    const e = opts.ease ?? ease.outCubic;
    return this.push({
      t: 0, dur, delay: opts.delay ?? 0, done: opts.done,
      step: (k) => {
        from ??= Object.fromEntries(Object.keys(end).map((p) => [p, obj[p]]));
        const v = e(k);
        for (const p in end) obj[p] = from[p] + (end[p] - from[p]) * v;
      },
    });
  }
  /** Call `fn` with 0..1 over `dur` seconds. */
  run(dur: number, fn: (k: number) => void, done?: () => void): Handle {
    return this.push({ t: 0, dur, delay: 0, step: fn, done });
  }
  after(seconds: number, fn: () => void): Handle {
    return this.push({ t: 0, dur: seconds, delay: 0, step: () => {}, done: fn });
  }
  every(seconds: number, fn: () => void): Handle {
    return this.push({ t: 0, dur: seconds, delay: 0, step: () => {}, done: fn, repeat: true });
  }
  /** For async cutscenes: `await tweens.wait(1)`. Never resolves if the scene ends first. */
  wait(seconds: number) { return new Promise<void>((r) => this.after(seconds, r)); }

  private push(job: Job): Handle {
    this.jobs.push(job);
    return { cancel: () => { job.dead = true; } };
  }
  update(dt: number) {
    for (const j of [...this.jobs]) {
      if (j.dead) continue;
      let left = dt;
      if (j.delay > 0) { j.delay -= dt; if (j.delay > 0) continue; left = -j.delay; }
      j.t += left;
      j.step(j.dur <= 0 ? 1 : Math.min(1, j.t / j.dur));
      if (j.t >= j.dur) {
        if (j.repeat) j.t -= j.dur; else j.dead = true;
        j.done?.();
      }
    }
    this.jobs = this.jobs.filter((j) => !j.dead);
  }
  clear() { for (const j of this.jobs) j.dead = true; this.jobs = []; }
}
