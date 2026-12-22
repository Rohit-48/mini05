import * as THREE from 'three';
import { toon, addOutlines, setFlash, type ToonMaterial } from '../render/toon';
import { taper } from '../render/environment';
import { rand } from '../core/math';
import { FaceTexture, type Expression } from './face';
import { PoseAnimator, type JointName, type Rig } from './pose';
import { SpringStrand } from './spring';

export interface CharacterSpec {
  height?: number; skin?: string; eyes?: string;
  hair?: { color: string; style?: 'short' | 'long' | 'ponytail' | 'twintails' | 'none' };
  outfit?: { top?: string; bottom?: string; trim?: string; legs?: string; shoes?: string; style?: 'coat' | 'skirt' | 'trousers' };
  weapon?: { kind: 'katana' | 'club' | 'staff'; color?: string; glow?: number } | null;
  scarf?: string; horns?: string; foxEars?: string; mask?: string;
  /** Wider torso and limbs. 1 is normal. */
  bulk?: number;
  expression?: Expression;
}

const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** What games talk to, whether the body is procedural or an imported VRM avatar. */
export interface Actor3D {
  object: THREE.Group; anim: PoseAnimator;
  setExpression(e: Expression): void;
  update(dt: number): void;
  flash(amount: number, color?: THREE.ColorRepresentation): void;
  /** World position of the weapon tip, or of the right hand. */
  tip(): THREE.Vector3;
}

/** A complete toon character built from code: no model files needed. */
export class AnimeCharacter implements Actor3D {
  readonly object = new THREE.Group();
  readonly anim: PoseAnimator;
  readonly joints: Record<JointName, THREE.Group>;
  private strands: SpringStrand[] = [];
  private face: FaceTexture;
  private mood: Expression;
  private blink = 2;
  private tipNode = new THREE.Object3D();
  talking = false;

  constructor(spec: CharacterSpec = {}) {
    const skin = spec.skin ?? '#ffe3d3', bulk = spec.bulk ?? 1, fit = spec.outfit ?? {}, hair = spec.hair ?? { color: '#3a3550' };
    const m = {
      skin: toon({ color: skin, rim: 0.25 }), hair: toon({ color: hair.color, rim: 0.5, rimColor: '#ffffff' }),
      top: toon(fit.top ?? '#33406e'), bottom: toon(fit.bottom ?? '#262c4d'), trim: toon(fit.trim ?? '#ff5d8f'),
      legs: toon(fit.legs ?? '#2b2740'), shoes: toon(fit.shoes ?? '#3b2a35'),
    };
    this.mood = spec.expression ?? 'neutral';
    const J = (parent: THREE.Object3D, x: number, y: number, z = 0) => { const g = new THREE.Group(); g.position.set(x, y, z); parent.add(g); return g; };
    const mesh = (parent: THREE.Object3D, g: THREE.BufferGeometry, mat: THREE.Material) => { const o = new THREE.Mesh(g, mat); o.castShadow = true; parent.add(o); return o; }; // characters don't shadow themselves: it keeps the cel shading clean

    // Skeleton in a T-pose facing +Z. The character's left is +X.
    const hips = J(this.object, 0, 0.86), spine = J(hips, 0, 0.1), chest = J(spine, 0, 0.15), head = J(chest, 0, 0.25);
    const sx = 0.135 * bulk, arm = (s: number) => { const u = J(chest, s * sx, 0.155), e = J(u, s * 0.23, 0); return [u, e, J(e, s * 0.22, 0)]; };
    const [armL, elbowL, handL] = arm(1), [armR, elbowR, handR] = arm(-1);
    const leg = (s: number) => { const u = J(hips, s * 0.078 * bulk, -0.03), k = J(u, 0, -0.39); return [u, k]; };
    const [legL, kneeL] = leg(1), [legR, kneeR] = leg(-1);
    this.joints = { hips, spine, chest, head, armL, armR, elbowL, elbowR, handR, legL, legR, kneeL, kneeR };

    const lathe = (pts: [number, number][], depth = 0.72) => { const g = new THREE.LatheGeometry(pts.map(([r, y]) => new THREE.Vector2(r * bulk, y)), 20); g.scale(1, 1, depth); g.computeVertexNormals(); return g; };
    // Torso
    mesh(hips, lathe([[0.001, -0.1], [0.12, -0.08], [0.128, -0.02], [0.105, 0.08], [0.098, 0.13]]), m.bottom);
    mesh(spine, lathe([[0.1, -0.04], [0.096, 0.04], [0.108, 0.14], [0.115, 0.2]]), m.top);
    mesh(chest, lathe([[0.108, -0.02], [0.128, 0.06], [0.133, 0.12], [0.105, 0.185], [0.05, 0.205], [0.001, 0.21]]), m.top);
    mesh(chest, lathe([[0.06, 0.17], [0.072, 0.215], [0.066, 0.225]], 0.85), m.trim);
    mesh(hips, lathe([[0.106, 0.075], [0.112, 0.1], [0.106, 0.125]]), m.trim);
    mesh(chest, new THREE.CylinderGeometry(0.036, 0.042, 0.13, 10).translate(0, 0.23, 0), m.skin);
    for (const s of [-1, 1]) { const l = mesh(chest, taper([V(s * 0.05, 0.2, 0.05), V(s * 0.03, 0.12, 0.1), V(s * 0.008, 0.02, 0.098)], 0.013), m.trim); l.userData.noOutline = true; }
    if (fit.style !== 'trousers') {
      const coat = fit.style === 'coat', len = coat ? 0.4 : 0.22;
      const g = lathe([[0.108, 0.09], [0.135, -0.02], [0.17, -len * 0.55], [coat ? 0.2 : 0.23, -len]], 0.85), p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) if (p.getY(i) < -0.02) { const a = Math.atan2(p.getX(i), p.getZ(i)), w = 1 + Math.cos(a * 10) * 0.06 * Math.min(1, -p.getY(i) * 6); p.setXYZ(i, p.getX(i) * w, p.getY(i), p.getZ(i) * w); }
      g.computeVertexNormals();
      mesh(hips, g, toon({ color: coat ? fit.top ?? '#33406e' : fit.bottom ?? '#262c4d', side: THREE.DoubleSide }));
      const hem = mesh(hips, lathe(coat ? [[0.196, -len + 0.03], [0.205, -len]] : [[0.222, -len + 0.025], [0.236, -len]], 0.86), toon({ color: fit.trim ?? '#ff5d8f', side: THREE.DoubleSide })); hem.userData.noOutline = true;
    }
    // Limbs
    const limb = (parent: THREE.Object3D, len: number, r0: number, r1: number, mat: THREE.Material, axis: 'x' | 'y', sign: number) => {
      const g = new THREE.CapsuleGeometry(r0 * bulk, Math.max(0.01, len - r0), 4, 12), p = g.getAttribute('position');
      for (let i = 0; i < p.count; i++) { const k = 1 + (r1 / r0 - 1) * (0.5 - p.getY(i) / len); p.setX(i, p.getX(i) * k); p.setZ(i, p.getZ(i) * k); }
      g.translate(0, -len / 2, 0); if (axis === 'x') g.rotateZ(sign * Math.PI / 2);
      g.computeVertexNormals(); return mesh(parent, g, mat);
    };
    for (const [u, e, hnd, s] of [[armL, elbowL, handL, 1], [armR, elbowR, handR, -1]] as const) {
      limb(u, 0.25, 0.045, 0.038, m.top, 'x', s); limb(e, 0.22, 0.041, 0.05, m.top, 'x', s);
      mesh(e, new THREE.CylinderGeometry(0.053 * bulk, 0.053 * bulk, 0.03, 12).rotateZ(Math.PI / 2).translate(s * 0.195, 0, 0), m.trim);
      mesh(hnd, new THREE.SphereGeometry(0.038 * bulk, 10, 8).scale(1.25, 0.8, 1).translate(s * 0.025, 0, 0), m.skin);
    }
    for (const [u, k] of [[legL, kneeL], [legR, kneeR]]) {
      limb(u, 0.41, 0.068, 0.05, fit.style === 'skirt' ? m.skin : m.legs, 'y', 1); limb(k, 0.38, 0.051, 0.036, m.legs, 'y', 1);
      mesh(k, new THREE.CylinderGeometry(0.05 * bulk, 0.044 * bulk, 0.17, 12).translate(0, -0.29, 0), m.shoes);
      mesh(k, new THREE.SphereGeometry(0.05 * bulk, 12, 8).scale(0.92, 0.72, 1.6).translate(0, -0.4, 0.03), m.shoes);
    }

    // Head: a sphere pulled into an anime face, with the features projected from the front.
    const R = 0.152, C = 0.135;
    const hg = new THREE.SphereGeometry(R, 32, 24), hp = hg.getAttribute('position'), uv = hg.getAttribute('uv');
    for (let i = 0; i < hp.count; i++) {
      let x = hp.getX(i), y = hp.getY(i), z = hp.getZ(i);
      const d = Math.max(0, -y / R);
      x *= 1 - 0.46 * d ** 1.7; z *= z > 0 ? 1 - 0.12 * d : 1 - 0.3 * d; y *= y < 0 ? 1.12 : 1.04;
      if (z > 0) z = z * 0.9 + 0.012 * d;
      hp.setXYZ(i, x, y + C, z);
      const front = hp.getZ(i) > 0.01;
      uv.setXY(i, front ? 0.5 + x / (R * 2.1) : 0.02, front ? 0.5 + y / (R * 2.3) : 0.02);
    }
    hg.computeVertexNormals();
    // Flatten the vertical shading so the face lights as one clean plane from cheek to cheek.
    const hn = hg.getAttribute('normal');
    for (let i = 0; i < hn.count; i++) { const v = V(hn.getX(i) * 0.8, hn.getY(i) * 0.15 + 0.22, hn.getZ(i)).normalize(); hn.setXYZ(i, v.x, v.y, v.z); }
    this.face = new FaceTexture({ eye: spec.eyes ?? '#3aa0ff', brow: hair.color === '#ffffff' ? '#8a8aa5' : `#${new THREE.Color(hair.color).multiplyScalar(0.5).getHexString()}`, skin });
    mesh(head, hg, toon({ map: this.face.texture, steps: 2, rim: 0.15, emissive: '#3a2830' }));
    for (const s of [-1, 1]) mesh(head, new THREE.SphereGeometry(0.027, 8, 8).scale(0.5, 1.2, 0.8).translate(s * 0.149, C - 0.01, -0.005), m.skin);
    if (hair.style !== 'none') this.buildHair(head, hair.style ?? 'short', m.hair, m.trim, R, C, chest, mesh);
    if (spec.mask) {
      const mk = toon({ color: spec.mask, rim: 0.2 });
      mesh(head, new THREE.SphereGeometry(R * 1.05, 24, 12, 0.35, 2.44, Math.PI * 0.53, Math.PI * 0.3).scale(0.9, 1.1, 0.98).translate(0, C, 0), mk);
      for (const s of [-1, 1]) mesh(head, taper([V(s * 0.05, C - 0.1, 0.12), V(s * 0.052, C - 0.075, 0.143), V(s * 0.05, C - 0.045, 0.148)], 0.012), toon('#fff4dc'));
    }
    if (spec.horns) for (const s of [-1, 1]) mesh(head, taper([V(s * 0.075, C + 0.1, 0.07), V(s * 0.1, C + 0.19, 0.1), V(s * 0.075, C + 0.29, 0.08)], 0.031, { sides: 8 }), toon({ color: spec.horns }));
    if (spec.foxEars) for (const s of [-1, 1]) {
      const ear = mesh(head, new THREE.ConeGeometry(0.056, 0.15, 5).scale(1, 1, 0.5), toon({ color: spec.foxEars })); ear.position.set(s * 0.092, C + 0.17, 0); ear.rotation.z = -s * 0.3;
      const inn = mesh(ear, new THREE.ConeGeometry(0.034, 0.1, 5).scale(1, 1, 0.5).translate(0, -0.012, 0.014), toon('#ffb3c4')); inn.userData.noOutline = true;
    }
    if (spec.foxEars) this.strand(hips, toon({ color: spec.foxEars, rim: 0.4 }), { length: 0.55, width: 0.095, flat: 1, dir: [0, 0.35, -1], shape: 'puff', stiffness: 0.35, gravity: 2 }, V(0, 0, -0.08));
    if (spec.scarf) {
      const sm = toon({ color: spec.scarf, side: THREE.DoubleSide });
      mesh(chest, new THREE.TorusGeometry(0.066, 0.031, 8, 18).rotateX(Math.PI / 2).scale(1.05, 1, 0.95).translate(0, 0.215, 0.004), sm);
      for (const s of [-1, 1]) this.strand(chest, sm, { length: 0.72 + s * 0.08, width: 0.046, flat: 0.2, dir: [s * 0.2, -0.25, -1], shape: 'ribbon', segments: 9, stiffness: 0.1, gravity: 4.5, wind: 1.1, avoid: { object: spine, radius: 0.17 } }, V(s * 0.03, 0.2, -0.075));
    }
    if (spec.weapon) this.buildWeapon(handR, spec.weapon, mesh);
    else handR.add(this.tipNode);

    addOutlines(this.object, 0.0062);
    const scale = (spec.height ?? 1.62) / 1.56;
    this.object.scale.setScalar(scale);
    this.anim = new PoseAnimator({ joints: this.joints, hipsHeight: 0.86 } satisfies Rig);
    this.anim.update(1);
    this.setExpression(this.mood);
  }

  private strand(parent: THREE.Object3D, mat: THREE.Material, o: ConstructorParameters<typeof SpringStrand>[2], at: THREE.Vector3) {
    const a = new THREE.Object3D(); a.position.copy(at); parent.add(a);
    this.strands.push(new SpringStrand(a, mat, o));
  }
  private buildHair(head: THREE.Group, style: string, mat: ToonMaterial, trim: THREE.Material, R: number, C: number, chest: THREE.Object3D, mesh: (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => THREE.Mesh) {
    const hr = R * 1.1;
    // Crown, plus a shell round the back and sides that leaves the face open.
    mesh(head, new THREE.SphereGeometry(hr, 28, 12, 0, Math.PI * 2, 0, Math.PI * 0.4).scale(1, 1.05, 1.02).translate(0, C + 0.004, -0.004), mat);
    mesh(head, new THREE.SphereGeometry(hr, 24, 14, Math.PI * 0.94, Math.PI * 1.12, Math.PI * 0.3, Math.PI * 0.4).scale(1, 1.05, 1.02).translate(0, C + 0.004, -0.004), mat);
    // Bangs: overlapping locks from the crown to the brow.
    const n = 7;
    for (let i = 0; i < n; i++) {
      const u = (i / (n - 1)) * 2 - 1, a = u * 1.05, x = Math.sin(a), z = Math.cos(a), drop = [0.0, 0.028, 0.012, 0.046, 0.016, 0.03, 0.0][i];
      mesh(head, taper([V(x * 0.06, C + 0.155, z * 0.07), V(x * hr * 0.93, C + 0.115, z * hr * 0.98), V(x * hr * 1.03 + u * 0.004, C + 0.062, z * hr * 1.03), V(x * hr * 0.99 + (i % 2 ? 0.02 : -0.012), C + 0.03 - drop, z * hr * 1.0)], 0.036, { flat: 0.62, segments: 9, power: 0.6 }), mat);
    }
    // Side locks frame the face.
    for (const s of [-1, 1]) {
      const l = style === 'short' ? 0.13 : 0.21;
      mesh(head, taper([V(s * 0.12, C + 0.1, 0.075), V(s * 0.158, C + 0.02, 0.07), V(s * 0.152, C - l * 0.5, 0.072), V(s * 0.125, C - l, 0.085)], 0.031, { flat: 0.62, segments: 9 }), mat);
      mesh(head, taper([V(s * 0.12, C + 0.09, 0.02), V(s * 0.166, C, 0.02), V(s * 0.155, C - l * 0.8, 0.0)], 0.036, { flat: 0.7 }), mat);
    }
    // Spiky nape and flyaway tufts.
    for (let i = 0; i < 7; i++) {
      const a = Math.PI + (i / 6 - 0.5) * 2.5, x = Math.sin(a), z = Math.cos(a), out = style === 'short' ? 1.32 : 1.1;
      mesh(head, taper([V(x * hr * 0.75, C + 0.04, z * hr * 0.75), V(x * hr * 1.06, C - 0.05, z * hr * 1.06), V(x * hr * out, C - (i % 2 ? 0.15 : 0.12), z * hr * out)], 0.046, { flat: 0.8 }), mat);
    }
    for (const [x, z, h] of [[0.02, 0.02, 0.09], [-0.05, -0.03, 0.06], [0.07, -0.05, 0.055]]) mesh(head, taper([V(x * 0.6, C + 0.14, z), V(x, C + 0.155 + h * 0.5, z - 0.02), V(x * 2.2, C + 0.15 + h, z - 0.07)], 0.02, { flat: 0.7 }), mat);

    const avoid = { object: chest, radius: 0.15 };
    if (style === 'ponytail') {
      mesh(head, new THREE.TorusGeometry(0.03, 0.013, 6, 12).translate(0, 0, 0).rotateX(0.7), trim).position.set(0, C + 0.09, -0.165);
      this.strand(head, mat, { length: 0.62, width: 0.066, flat: 0.75, dir: [0, 0.1, -1], stiffness: 0.16, segments: 9, avoid }, V(0, C + 0.09, -0.16));
    } else if (style === 'twintails') for (const s of [-1, 1]) {
      mesh(head, new THREE.SphereGeometry(0.03, 8, 8), trim).position.set(s * 0.15, C + 0.09, -0.05);
      this.strand(head, mat, { length: 0.66, width: 0.056, flat: 0.8, dir: [s * 0.8, -0.1, -0.35], stiffness: 0.14, segments: 9, avoid }, V(s * 0.15, C + 0.09, -0.05));
    } else if (style === 'long') for (const s of [-2, -1, 0, 1, 2])
      this.strand(head, mat, { length: 0.6 - Math.abs(s) * 0.05, width: 0.06, flat: 0.6, dir: [s * 0.1, -1, -0.28], stiffness: 0.12, segments: 8, avoid }, V(s * 0.048, C - 0.02, -0.13 + Math.abs(s) * 0.02));
  }
  private buildWeapon(hand: THREE.Group, w: NonNullable<CharacterSpec['weapon']>, mesh: (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material) => THREE.Mesh) {
    // Built along +Z, the way a fist holds a handle.
    const g = new THREE.Group(); g.position.x = -0.03; hand.add(g);
    if (w.kind === 'katana') {
      const curve = (z: number) => -0.05 * (z / 0.95) ** 2, prof: number[] = [], idx: number[] = [];
      for (let i = 0; i <= 10; i++) { const z = 0.1 + (i / 10) * 0.85, t = i === 10 ? 0.12 : 1, y = curve(z); prof.push(0, y + 0.02 * t, z, 0.0065 * t, y, z, 0, y - 0.022 * t, z, -0.0065 * t, y, z); }
      for (let i = 0; i < 10; i++) for (let s = 0; s < 4; s++) { const a = i * 4 + s, b = i * 4 + ((s + 1) % 4); idx.push(a, a + 4, b, b, a + 4, b + 4); }
      const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.Float32BufferAttribute(prof, 3)); b.setIndex(idx);
      const blade = b.toNonIndexed(); blade.computeVertexNormals();
      mesh(g, blade, toon({ color: '#eaf4ff', side: THREE.DoubleSide, emissive: w.color ?? '#7fdcff', glow: w.glow ?? 0.35 }));
      mesh(g, new THREE.CylinderGeometry(0.045, 0.045, 0.014, 14).rotateX(Math.PI / 2).translate(0, 0, 0.09), toon('#d8b25a'));
      mesh(g, new THREE.CylinderGeometry(0.016, 0.018, 0.24, 8).rotateX(Math.PI / 2).translate(0, 0, -0.035), toon('#2a2140'));
      this.tipNode.position.set(0, -0.05, 0.95);
    } else if (w.kind === 'club') {
      mesh(g, new THREE.CylinderGeometry(0.085, 0.035, 0.72, 9).rotateX(Math.PI / 2).translate(0, 0, 0.36), toon(w.color ?? '#4c4560'));
      for (let i = 0; i < 12; i++) { const a = i * 2.4, z = 0.36 + (i / 12) * 0.32; const s = mesh(g, new THREE.ConeGeometry(0.02, 0.06, 5), toon('#e8d8b0')); s.position.set(Math.cos(a) * 0.085, Math.sin(a) * 0.085, z); s.rotation.z = a - Math.PI / 2; }
      this.tipNode.position.set(0, 0, 0.72);
    } else {
      mesh(g, new THREE.CylinderGeometry(0.014, 0.018, 1.1, 8).rotateX(Math.PI / 2).translate(0, 0, 0.15), toon('#6b4a3a'));
      mesh(g, new THREE.OctahedronGeometry(0.075), toon({ color: w.color ?? '#b58cff', emissive: w.color ?? '#b58cff', glow: w.glow ?? 1.2 })).position.z = 0.78;
      this.tipNode.position.set(0, 0, 0.78);
    }
    g.add(this.tipNode);
  }

  setExpression(e: Expression) { this.mood = e; this.face.draw(e, this.talking); }
  flash(amount: number, color?: THREE.ColorRepresentation) { setFlash(this.object, amount, color); }
  tip() { return this.tipNode.getWorldPosition(new THREE.Vector3()); }
  /** Call from render(). */
  update(dt: number) {
    this.anim.update(dt);
    this.blink -= dt;
    if (this.blink < 0) this.blink = rand.range(1.8, 5);
    this.face.draw(this.blink < 0.11 && this.mood !== 'happy' ? 'closed' : this.mood, this.talking && Math.sin(performance.now() / 55) > 0);
    for (const s of this.strands) s.update(dt);
  }
}
