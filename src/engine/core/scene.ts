import * as THREE from 'three';
import type { Game } from './game';
import { Entity } from './entity';
import { PhysicsWorld } from './physics';
import { Tweens } from './tween';
import { disposeTree } from './dispose';
import { Fx } from '../render/fx';

/** One screen or level. Extend it and override load / start / update. */
export class Scene {
  game!: Game;
  root = new THREE.Scene();
  camera: THREE.Camera = new THREE.PerspectiveCamera(50, 16 / 9, 0.1, 400);
  physics = new PhysicsWorld();
  tweens = new Tweens();
  entities: Entity[] = [];
  fx!: Fx;
  /** HTML layer for this scene's HUD. Removed with the scene. */
  ui!: HTMLElement;
  time = 0;

  /** Load files here. The previous scene has faded out by now. */
  async load(): Promise<void> {}
  start(): void {}
  /** Game logic, 60 times a second. Read input here. */
  update(_dt: number): void {}
  /** Runs instead of update() while game.paused is true. */
  pausedUpdate(_dt: number): void {}
  /** Visual-only work, once per drawn frame. */
  render(_dt: number): void {}
  stop(): void {}

  spawn<T extends Entity>(e: T, x?: number, y?: number, z = 0): T {
    if (x !== undefined) e.object.position.set(x, y ?? 0, z);
    this.root.add(e.object);
    this.entities.push(e);
    e._attach(this);
    return e;
  }
  tagged(tag: string): Entity[] { return this.entities.filter((e) => e.alive && e.tags.has(tag)); }
  nearest(tag: string, to: THREE.Vector3, max = Infinity): Entity | null {
    let best: Entity | null = null;
    for (const e of this.tagged(tag)) { const d = e.pos.distanceTo(to); if (d < max) { max = d; best = e; } }
    return best;
  }

  /** @internal */ _step(dt: number) {
    this.time += dt;
    for (const e of [...this.entities]) if (e.alive) e._update(dt);
    this.update(dt);
    this.physics.step(dt);
    this.tweens.update(dt);
    this.fx.update(dt);
    if (this.entities.some((e) => !e.alive)) {
      const dead = this.entities.filter((e) => !e.alive);
      this.entities = this.entities.filter((e) => e.alive);
      for (const e of dead) e._detach();
    }
  }
  /** @internal */ _render(dt: number, alpha: number) {
    for (const e of this.entities) e._render(dt, alpha);
    this.render(dt);
    this.fx.render(this.camera);
  }
  /** @internal */ _dispose() {
    this.stop();
    this.tweens.clear();
    for (const e of this.entities) e._detach();
    this.entities = [];
    disposeTree(this.root);
    this.ui.remove();
  }
}
