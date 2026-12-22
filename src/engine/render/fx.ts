import * as THREE from 'three';
import type { Scene } from '../core/scene';
import { ease, rand, TAU } from '../core/math';

export type Shape = 'dot' | 'star' | 'petal' | 'square' | 'streak' | 'ring';
const SHAPES: Shape[] = ['dot', 'star', 'petal', 'square', 'streak', 'ring'];

export interface BurstOptions {
  count?: number; shape?: Shape; color?: THREE.ColorRepresentation | THREE.ColorRepresentation[];
  size?: number; life?: number; speed?: number;
  /** Preferred direction; `spread` 0 is a tight jet, 1 is every direction. */
  dir?: [number, number, number]; spread?: number;
  gravity?: number; drag?: number;
  /** Glowing (adds light) instead of solid. Default true. */
  glow?: boolean;
  /** Keep on the z = 0 plane. */
  flat?: boolean;
  /** Random start offset. */
  area?: [number, number, number];
}
interface P { x: number; y: number; z: number; vx: number; vy: number; vz: number; life: number; max: number; size: number; rot: number; spin: number; g: number; drag: number; shape: number; r: number; gr: number; b: number; add: number; sway: number }

const MAX = 2500;
const vert = /* glsl */ `
attribute vec3 iPos; attribute vec4 iData; attribute vec4 iColor; attribute float iAdd;
varying vec2 vUv; varying vec4 vColor; varying float vShape, vAdd;
void main() {
  vUv = position.xy; vColor = iColor; vShape = iData.z; vAdd = iAdd;
  vec4 mv = modelViewMatrix * vec4(iPos, 1.0);
  vec2 c = position.xy;
  if (vShape == 2.0) c.x *= abs(cos(iData.y * 1.7)) * 0.8 + 0.2; // tumbling petal
  if (vShape == 4.0) c.y *= 0.13;
  float s = sin(iData.y), k = cos(iData.y);
  mv.xy += mat2(k, s, -s, k) * c * iData.x;
  gl_Position = projectionMatrix * mv;
}`;
const frag = /* glsl */ `
varying vec2 vUv; varying vec4 vColor; varying float vShape, vAdd;
void main() {
  vec2 p = vUv; float r = length(p), a = 1.0;
  if (vShape == 0.0) a = smoothstep(1.0, 0.2, r);
  else if (vShape == 1.0) a = smoothstep(0.12, 0.0, abs(p.x * p.y) + r * r * 0.1);
  else if (vShape == 2.0) { p.y += 0.1; a = 1.0 - smoothstep(0.9, 1.0, length(vec2(p.x * 1.9, p.y))); a *= smoothstep(0.0, 0.07, abs(p.x) + (0.75 - p.y) * 0.5); }
  else if (vShape == 4.0) a = smoothstep(1.0, 0.0, abs(p.x)) * smoothstep(1.0, 0.3, abs(p.y));
  else if (vShape == 5.0) a = smoothstep(1.0, 0.94, r) * smoothstep(0.74, 0.86, r);
  a *= vColor.a;
  if (a < 0.01) discard;
  gl_FragColor = vec4(vColor.rgb * a, a * (1.0 - vAdd)); // premultiplied: vAdd = 1 only adds light
}`;

const slashVert = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }';
const slashFrag = /* glsl */ `
uniform float t; uniform vec3 color; varying vec2 vUv;
void main() {
  float head = min(1.0, t * 2.4), tail = max(0.0, t * 1.7 - 0.7);
  float along = smoothstep(tail, head, vUv.x) * step(vUv.x, head);
  float w = sin(vUv.x * 3.14159);
  float band = smoothstep(1.0 - w * 0.95, 1.0, vUv.y);
  float a = step(0.12, band * along) * 0.55 + band * along;
  a *= 1.0 - smoothstep(0.7, 1.0, t);
  if (a < 0.01) discard;
  gl_FragColor = vec4(mix(color, vec3(1.6), smoothstep(0.55, 0.9, vUv.y * along)) * a, a * 0.35);
}`;

/** Particles, sword trails, shockwaves and floating text. Reach it as `scene.fx`. */
export class Fx {
  private list: P[] = [];
  private mesh: THREE.Mesh | null = null;
  private geo!: THREE.InstancedBufferGeometry;
  private floats: { el: HTMLElement; pos: THREE.Vector3; t: number; life: number; dx: number }[] = [];
  private emitters: { every: number; t: number; fn: () => void }[] = [];
  constructor(private scene: Scene) {}
  get count() { return this.list.length; }

  private init() {
    const g = (this.geo = new THREE.InstancedBufferGeometry());
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    for (const [n, s] of [['iPos', 3], ['iData', 4], ['iColor', 4], ['iAdd', 1]] as const) {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(MAX * s), s); a.setUsage(THREE.DynamicDrawUsage); g.setAttribute(n, a);
    }
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false,
      blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    }));
    this.mesh.frustumCulled = false; this.mesh.renderOrder = 10;
    this.scene.root.add(this.mesh);
  }

  burst(x: number, y: number, z: number, o: BurstOptions = {}) {
    if (!this.mesh) this.init();
    const colors = (Array.isArray(o.color) ? o.color : [o.color ?? '#ffffff']).map((c) => new THREE.Color(c));
    const spread = o.spread ?? 1, dir = o.dir ?? [0, 0, 0], area = o.area ?? [0, 0, 0];
    for (let i = o.count ?? 10; i > 0 && this.list.length < MAX; i--) {
      const u = rand.range(-1, 1), a = rand.next() * TAU, s = Math.sqrt(1 - u * u);
      const sp = (o.speed ?? 4) * rand.range(0.4, 1), c = rand.pick(colors), life = (o.life ?? 0.6) * rand.range(0.6, 1);
      const flat = o.flat ? 0 : 1;
      const vx = (dir[0] + (o.flat ? Math.cos(a) : s * Math.cos(a)) * spread) * sp, vy = (dir[1] + (o.flat ? Math.sin(a) : u) * spread) * sp;
      this.list.push({
        x: x + rand.range(-1, 1) * area[0], y: y + rand.range(-1, 1) * area[1], z: z + rand.range(-1, 1) * area[2],
        vx, vy, vz: (dir[2] + s * Math.sin(a) * spread) * sp * flat,
        life, max: life, size: (o.size ?? 0.15) * rand.range(0.6, 1.2), rot: o.shape === 'streak' ? Math.atan2(vy, vx) : rand.next() * TAU,
        spin: o.shape === 'streak' || o.shape === 'ring' ? 0 : rand.range(-4, 4), g: o.gravity ?? 0, drag: o.drag ?? 2,
        shape: SHAPES.indexOf(o.shape ?? 'dot'), r: c.r, gr: c.g, b: c.b, add: o.glow === false ? 0 : 1, sway: o.shape === 'petal' ? 1 : 0,
      });
    }
  }
  /** Call `fn` repeatedly for as long as the scene lives: falling petals, embers, rain. */
  emit(perSecond: number, fn: () => void) { this.emitters.push({ every: 1 / perSecond, t: 0, fn }); }

  /** Crescent sword trail. `yaw` is the facing, `roll` tilts the arc, `flip` reverses the swing. */
  slash(pos: THREE.Vector3, yaw: number, o: { roll?: number; radius?: number; arc?: number; color?: THREE.ColorRepresentation; flip?: boolean; life?: number } = {}) {
    const R = o.radius ?? 1.8, arc = o.arc ?? 3.4, n = 28, p: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let i = 0; i <= n; i++) {
      const a = (i / n - 0.5) * arc;
      for (const [r, v] of [[0.35, 0], [1, 1]]) { p.push(Math.sin(a) * R * r, 0, Math.cos(a) * R * r); uv.push(o.flip ? 1 - i / n : i / n, v); }
      if (i < n) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const mat = new THREE.ShaderMaterial({
      vertexShader: slashVert, fragmentShader: slashFrag, uniforms: { t: { value: 0 }, color: { value: new THREE.Color(o.color ?? '#6fd6ff') } },
      transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
    });
    const m = new THREE.Mesh(g, mat);
    m.position.copy(pos); m.rotation.set(0, yaw, o.roll ?? 0, 'YXZ'); m.renderOrder = 9;
    this.temp(m, o.life ?? 0.28, (k) => { mat.uniforms.t.value = k; });
  }
  /** Expanding ring on the ground. */
  ring(pos: THREE.Vector3, o: { radius?: number; color?: THREE.ColorRepresentation; life?: number } = {}) {
    const mat = new THREE.MeshBasicMaterial({ color: o.color ?? '#ffffff', transparent: true, side: THREE.DoubleSide, depthWrite: false, blending: THREE.AdditiveBlending });
    const m = new THREE.Mesh(new THREE.RingGeometry(0.86, 1, 48), mat);
    m.position.copy(pos); m.rotation.x = -Math.PI / 2;
    this.temp(m, o.life ?? 0.45, (k) => { m.scale.setScalar(0.1 + ease.outCubic(k) * (o.radius ?? 3)); mat.opacity = 1 - k * k; });
  }
  private temp(m: THREE.Mesh, life: number, fn: (k: number) => void) {
    fn(0); this.scene.root.add(m);
    this.scene.tweens.run(life, fn, () => { m.removeFromParent(); m.geometry.dispose(); (m.material as THREE.Material).dispose(); });
  }
  /** Damage numbers and shouts that rise from a point in the world. */
  text(pos: THREE.Vector3, text: string, o: { color?: string; size?: number; life?: number } = {}) {
    const el = document.createElement('div');
    el.className = 'kz-float'; el.textContent = text; el.style.color = o.color ?? '#fff'; el.style.fontSize = `${o.size ?? 26}px`;
    this.scene.ui.append(el);
    this.floats.push({ el, pos: pos.clone(), t: 0, life: o.life ?? 0.8, dx: rand.range(-30, 30) });
  }

  /** @internal */ update(dt: number) {
    for (const e of this.emitters) { e.t += dt; while (e.t >= e.every) { e.t -= e.every; e.fn(); } }
    for (const p of this.list) {
      p.life -= dt;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k; p.vz *= k; p.vy = p.vy * k - p.g * dt;
      if (p.sway) p.vx += Math.sin(p.life * 2.2 + p.size * 90) * dt * 1.5;
      p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt; p.rot += p.spin * dt;
    }
    this.list = this.list.filter((p) => p.life > 0);
    for (const f of this.floats) f.t += dt;
  }
  /** @internal */ render(camera: THREE.Camera) {
    if (this.mesh) {
      const [a, b, c, d] = ['iPos', 'iData', 'iColor', 'iAdd'].map((n) => this.geo.getAttribute(n) as THREE.InstancedBufferAttribute);
      this.list.forEach((p, i) => {
        const k = p.life / p.max, fade = p.sway ? Math.min(1, k * 4, (1 - k) * 6) : Math.min(1, k * 2);
        a.setXYZ(i, p.x, p.y, p.z); b.setXYZW(i, p.shape === 5 ? p.size * (1 - k * k) : p.size * (p.sway ? 1 : 0.4 + 0.6 * k), p.rot, p.shape, 0);
        c.setXYZW(i, p.r, p.gr, p.b, fade); d.setX(i, p.add);
      });
      this.geo.instanceCount = this.list.length;
      for (const x of [a, b, c, d]) x.needsUpdate = true;
    }
    const { width, height } = this.scene.game, v = new THREE.Vector3();
    this.floats = this.floats.filter((f) => {
      const k = f.t / f.life;
      if (k >= 1) { f.el.remove(); return false; }
      v.copy(f.pos).project(camera);
      const pop = k < 0.15 ? 1.7 - k * 4.6 : 1;
      f.el.style.transform = `translate(${(v.x * 0.5 + 0.5) * width + f.dx * ease.outCubic(k)}px, ${(0.5 - v.y * 0.5) * height - 60 * ease.outCubic(k)}px) translate(-50%,-50%) scale(${pop})`;
      f.el.style.opacity = v.z > 1 ? '0' : String(Math.min(1, (1 - k) * 3));
      return true;
    });
  }
}
