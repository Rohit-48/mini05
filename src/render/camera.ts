import * as THREE from 'three';
import type { Scene } from '../core/scene';
import { clamp, damp, dampAngle, angleDelta, lerp } from '../core/math';

/** Screen shake that grows with the square of its strength, so small hits stay subtle. */
class Shake {
  private trauma = 0; private t = 0;
  add(v: number) { this.trauma = Math.min(1, this.trauma + v); }
  sample(dt: number, still = false) {
    this.t += dt * 34; this.trauma = Math.max(0, this.trauma - dt * 1.8);
    const k = still ? 0 : this.trauma ** 2, w = (o: number) => Math.sin(this.t * 1.1 + o) * 0.6 + Math.sin(this.t * 2.3 + o * 2) * 0.4;
    return { x: w(0) * k, y: w(4) * k, r: w(8) * k };
  }
}

/** Over-the-shoulder camera for 3D action games, with lock-on and wall avoidance. */
export class FollowCamera {
  yaw = 0; pitch = 0.28; distance = 5.2; height = 1.35; sensitivity = 0.0026; invertY = false;
  /** Keep this point in view as well as the player. */
  lockTarget: THREE.Vector3 | null = null;
  baseFov = 50;
  private shakeState = new Shake();
  private look = new THREE.Vector3(); private dist = 5.2; private kick = 0; private fresh = true;
  constructor(private scene: Scene, readonly camera: THREE.PerspectiveCamera, private mask = 1) {}
  shake(v: number) { this.shakeState.add(v); }
  /** Momentary zoom: positive widens (dash), negative tightens (heavy hit). */
  punch(degrees: number) { this.kick = degrees; }
  /** Turn a stick direction into a world direction as seen by the player. */
  toWorld(m: { x: number; y: number }) {
    const s = Math.sin(this.yaw), c = Math.cos(this.yaw);
    return { x: -m.x * c + m.y * s, z: m.x * s + m.y * c };
  }
  /** Call every step with this step's look input. */
  update(look: { x: number; y: number }) {
    this.yaw -= look.x * this.sensitivity;
    this.pitch = clamp(this.pitch + look.y * this.sensitivity * (this.invertY ? -1 : 1), -0.25, 1.2);
  }
  /** Call from render() with the interpolated player position. */
  render(target: THREE.Vector3, dt: number) {
    const want = target.clone(); want.y += this.height;
    if (this.lockTarget) {
      const dx = this.lockTarget.x - target.x, dz = this.lockTarget.z - target.z, d = Math.hypot(dx, dz);
      if (d > 0.8) this.yaw = dampAngle(this.yaw, Math.atan2(dx, dz) + clamp(angleDelta(Math.atan2(dx, dz), this.yaw), -0.35, 0.35), 5, dt);
      want.lerp(this.lockTarget, clamp(0.4 - d * 0.02, 0.1, 0.35));
    }
    if (this.fresh) { this.look.copy(want); this.fresh = false; }
    this.look.x = damp(this.look.x, want.x, 14, dt); this.look.y = damp(this.look.y, want.y, 9, dt); this.look.z = damp(this.look.z, want.z, 14, dt);
    const dir = new THREE.Vector3(-Math.sin(this.yaw) * Math.cos(this.pitch), Math.sin(this.pitch), -Math.cos(this.yaw) * Math.cos(this.pitch));
    const hit = this.scene.physics.raycast(this.look, dir, this.distance + 0.3, this.mask);
    const free = hit ? Math.max(1, hit.dist - 0.3) : this.distance;
    this.dist = free < this.dist ? free : damp(this.dist, free, 5, dt);
    const s = this.shakeState.sample(dt, this.scene.game.post?.reducedMotion);
    this.camera.position.copy(this.look).addScaledVector(dir, this.dist);
    this.camera.position.y = Math.max(0.25, this.camera.position.y);
    this.camera.lookAt(this.look);
    this.camera.translateX(s.x * 0.35); this.camera.translateY(s.y * 0.35); this.camera.rotateZ(s.r * 0.05);
    this.kick = damp(this.kick, 0, 7, dt);
    this.camera.fov = this.baseFov + this.kick; this.camera.updateProjectionMatrix();
  }
}

/** Side-view or top-down camera that follows a target inside level bounds. */
export class Camera2D {
  readonly camera: THREE.OrthographicCamera;
  /** Level limits as [left, bottom, right, top]. */
  bounds: [number, number, number, number] | null = null;
  lookAhead = 1.6;
  private shakeState = new Shake(); private ahead = 0; private x = 0; private y = 0; private fresh = true;
  /** `height` is how many world units fit vertically on screen. */
  constructor(private scene: Scene, readonly height = 12) {
    this.camera = new THREE.OrthographicCamera(-height, height, height / 2, -height / 2, 0.1, 200);
    this.camera.position.z = 100;
    scene.camera = this.camera;
  }
  shake(v: number) { this.shakeState.add(v); }
  render(target: THREE.Vector3, facing: number, dt: number) {
    const w = (this.camera.right - this.camera.left) / 2, half = this.height / 2;
    this.ahead = damp(this.ahead, facing * this.lookAhead, 2.5, dt);
    let x = target.x + this.ahead, y = target.y + 0.6;
    if (this.bounds) {
      const [l, b, r, t] = this.bounds;
      x = r - l < w * 2 ? lerp(l, r, 0.5) : clamp(x, l + w, r - w);
      y = t - b < half * 2 ? lerp(b, t, 0.5) : clamp(y, b + half, t - half);
    }
    if (this.fresh) { this.x = x; this.y = y; this.fresh = false; }
    this.x = damp(this.x, x, 9, dt); this.y = damp(this.y, y, 6, dt);
    const s = this.shakeState.sample(dt, this.scene.game.post?.reducedMotion);
    this.camera.position.x = this.x + s.x * 0.5; this.camera.position.y = this.y + s.y * 0.5;
  }
}
