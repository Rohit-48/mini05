import * as THREE from 'three';
import type { Scene } from './scene';
import type { Body, BodyOptions } from './physics';
import { disposeTree } from './dispose';

/** A thing in the scene: an Object3D, an optional physics body, tags and components. */
export class Entity {
  scene!: Scene;
  object: THREE.Object3D;
  body: Body | null = null;
  tags = new Set<string>();
  alive = true;
  /** Where the object sits relative to the body centre. */
  bodyOffset = new THREE.Vector3();
  private components: Component[] = [];

  constructor(object: THREE.Object3D = new THREE.Group(), ...tags: string[]) {
    this.object = object;
    for (const t of tags) this.tags.add(t);
  }
  /** Centre position: the body's if there is one. */
  get pos(): THREE.Vector3 {
    return this.body ? new THREE.Vector3(this.body.pos.x, this.body.pos.y, this.body.pos.z) : this.object.position.clone();
  }
  add<T extends Component>(c: T): T {
    c.entity = this;
    this.components.push(c);
    if (this.scene) c.start();
    return c;
  }
  get<T extends Component>(type: abstract new (...a: never[]) => T): T | undefined {
    return this.components.find((c): c is T => c instanceof type);
  }
  /** Give the entity a physics body. `anchor: 'feet'` puts the object's origin at the bottom of the box. */
  setBody(o: BodyOptions, anchor: 'center' | 'feet' = 'center'): Body {
    const p = this.object.position;
    if (anchor === 'feet') this.bodyOffset.set(0, -o.h / 2, 0);
    this.body = this.scene.physics.add({ x: p.x - this.bodyOffset.x, y: p.y - this.bodyOffset.y, z: p.z - this.bodyOffset.z, ...o, owner: this });
    return this.body;
  }
  destroy() { this.alive = false; }

  /** @internal */ _attach(scene: Scene) { this.scene = scene; for (const c of this.components) c.start(); }
  /** @internal */ _update(dt: number) { for (const c of this.components) { if (!this.alive) return; if (c.enabled) c.update(dt); } }
  /** @internal */ _render(dt: number, alpha: number) {
    if (this.body) {
      const { pos, prev } = this.body;
      this.object.position.set(prev.x + (pos.x - prev.x) * alpha, prev.y + (pos.y - prev.y) * alpha, prev.z + (pos.z - prev.z) * alpha).add(this.bodyOffset);
    }
    for (const c of this.components) if (c.enabled) c.render(dt, alpha);
  }
  /** @internal */ _detach() { for (const c of this.components) c.stop(); if (this.body) this.scene.physics.remove(this.body); this.object.removeFromParent(); disposeTree(this.object); }
}

/** Behaviour attached to an entity. Override what you need. */
export abstract class Component {
  entity!: Entity;
  enabled = true;
  get scene() { return this.entity.scene; }
  get game() { return this.entity.scene.game; }
  /** Once, when the entity is in the scene. */
  start(): void {}
  /** Game logic, 60 times a second. */
  update(_dt: number): void {}
  /** Visual-only work, once per drawn frame. */
  render(_dt: number, _alpha: number): void {}
  stop(): void {}
}
