import { AnimeCharacter, Rng, THREE, addOutlines, ease, toon, type Motion } from 'kaze';
import { at, len } from './place';

const V = THREE.Vector3, INK = '#2a1a1c';
function paint(w: number, h: number, fn: (c: CanvasRenderingContext2D, r: Rng) => void) { const cv = document.createElement('canvas'); cv.width = w; cv.height = h; fn(cv.getContext('2d')!, new Rng(w + h)); const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t; }
/** Sun-bleached orange panels with chipped paint and moss. */
const panels = (rows: number, text = '') => paint(1024, 320, (c, r) => {
  c.fillStyle = '#c4703c'; c.fillRect(0, 0, 1024, 320); const h = 320 / rows;
  for (let i = 0; i < rows; i++) { c.fillStyle = r.pick(['#cf7d45', '#bd6735', '#d98a50', '#c27040']); c.fillRect(0, i * h, 1024, h - 5); c.fillStyle = '#6b3524'; c.fillRect(0, (i + 1) * h - 6, 1024, 6); c.fillStyle = '#eba468'; c.fillRect(0, i * h, 1024, 4); }
  const patch = (col: string, n: number, s: number) => { c.fillStyle = col; for (let i = 0; i < n; i++) { const x = r.range(0, 1024), y = r.range(0, 320); c.beginPath(); for (let k = 0; k < 9; k++) { const a = (k / 9) * 6.28, q = s * r.range(0.35, 1); c.lineTo(x + Math.cos(a) * q * 1.9, y + Math.sin(a) * q); } c.fill(); } };
  patch('#8b9440', 8, 26); patch('#e9b27a', 14, 13); patch('#8f4a2c', 16, 14); c.fillStyle = '#5b2d20'; for (let i = 0; i < 60; i++) c.fillRect(r.range(0, 1024), r.range(0, 320), r.range(8, 50), 2);
  if (text) { c.font = '900 92px Impact, "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillStyle = '#23181a'; c.letterSpacing = '6px'; c.fillText(text, 487, 150, 400); c.fillStyle = '#c77440'; for (let i = 0; i < 40; i++) c.fillRect(r.range(240, 740), r.range(100, 200), r.range(2, 8), 2); }
});
const add = (p: THREE.Object3D, g: THREE.BufferGeometry, m: THREE.Material, pos: THREE.Vector3) => { const o = new THREE.Mesh(g, m); o.position.copy(pos); o.castShadow = o.receiveShadow = true; p.add(o); return o; };
/** Box covering a rectangle on the picture. */
const box = (p: THREE.Object3D, m: THREE.Material, x0: number, y0: number, x1: number, y1: number, d: number, z = 0) => add(p, new THREE.BoxGeometry(len(x1 - x0, z), len(y1 - y0, z), d), m, at((x0 + x1) / 2, (y0 + y1) / 2, z));
const flat = (m: string) => toon({ color: m, rim: 0 });
function wheel(p: THREE.Object3D, x: number, y: number, r: number, z: number) {
  const R = len(r, z), c = at(x, y, z), g = new THREE.Group(); g.position.copy(c); p.add(g); tyre(g, R);
}
/** Wheels are found by `userData.wheel` (their radius) and turned while driving. */
function tyre(g: THREE.Group, R: number) {
  g.userData.wheel = R; add(g, new THREE.BoxGeometry(R * 1.02, R * 0.16, 0.19), flat('#7a3d28'), new V()); add(g, new THREE.BoxGeometry(R * 0.16, R * 1.02, 0.19), flat('#7a3d28'), new V());
  add(g, new THREE.TorusGeometry(R * 0.76, R * 0.27, 10, 26), flat('#2b2a30'), new V()); add(g, new THREE.CylinderGeometry(R * 0.55, R * 0.55, 0.16, 20).rotateX(Math.PI / 2), flat('#b4643a'), new V()); add(g, new THREE.CylinderGeometry(R * 0.2, R * 0.2, 0.24, 12).rotateX(Math.PI / 2), flat('#e8c08e'), new V());
}
/** Mechanical link with round joints at both ends. */
function link(p: THREE.Object3D, a: [number, number], b: [number, number], w: number, z: number, color = '#c06a38') {
  const A = at(...a, z), B = at(...b, z), d = B.clone().sub(A), o = add(p, new THREE.BoxGeometry(d.length(), len(w, z), 0.2), flat(color), A.clone().add(B).multiplyScalar(0.5)); o.rotation.z = Math.atan2(d.y, d.x);
  for (const q of [A, B]) { add(p, new THREE.CylinderGeometry(len(w * 0.72, z), len(w * 0.72, z), 0.28, 20).rotateX(Math.PI / 2), flat('#d98a50'), q); add(p, new THREE.CylinderGeometry(len(w * 0.32, z), len(w * 0.32, z), 0.34, 14).rotateX(Math.PI / 2), flat('#7a3d28'), q); }
}

/** Flexible white picking arm. */
export class Arm {
  tip: THREE.Vector3; readonly claw = new THREE.Group(); private mesh: THREE.Mesh; private t = Math.random() * 9;
  constructor(parent: THREE.Object3D, private root: THREE.Vector3, private side: number, readonly home: THREE.Vector3, private wave: number, clawed = true, private depth = 0.9) {
    this.tip = home.clone();
    const hose = paint(16, 64, (c) => { c.fillStyle = '#f3efda'; c.fillRect(0, 0, 16, 64); c.fillStyle = '#3f4a48'; c.fillRect(0, 0, 16, 9); c.fillStyle = '#c9cdb8'; c.fillRect(0, 9, 16, 12); }).clone(); hose.wrapS = hose.wrapT = THREE.RepeatWrapping; hose.rotation = Math.PI / 2; hose.repeat.set(1, 34);
    this.mesh = new THREE.Mesh(this.tube(), toon({ map: hose, rim: 0.1 })); this.mesh.castShadow = true; this.mesh.frustumCulled = false; parent.add(this.mesh);
    if (clawed) { const w = flat('#fffbe8'); add(this.claw, new THREE.CylinderGeometry(0.05, 0.035, 0.09, 10), w, new V()); for (let i = 0; i < 3; i++) { const f = add(this.claw, new THREE.CapsuleGeometry(0.012, 0.09, 3, 6), w, new V(Math.cos(i * 2.1) * 0.055, 0.08, Math.sin(i * 2.1) * 0.055)); f.rotation.set(Math.sin(i * 2.1) * 0.35, 0, -Math.cos(i * 2.1) * 0.35); } addOutlines(this.claw, 0.005, INK); parent.add(this.claw); }
    this.update(0);
  }
  private tube() {
    const a = this.root, b = this.tip, d = b.clone().sub(a), n = new V(-d.y, d.x, 0).normalize(), s = Math.sin(this.t * 0.9) * 0.07, w = this.wave;
    return new THREE.TubeGeometry(new THREE.CatmullRomCurve3([a, a.clone().add(new V(this.side * 0.34, -0.16, 0.12)), a.clone().lerp(b, 0.36).addScaledVector(n, w * 0.5 + s).setZ(this.depth), a.clone().lerp(b, 0.72).addScaledVector(n, -w * 0.42 - s).setZ(this.depth - 0.1), b], false, 'centripetal'), 56, 0.034, 7);
  }
  update(dt: number) {
    this.t += dt; const g = this.tube();
    if (dt) { for (const k of ['position', 'normal']) { const to = this.mesh.geometry.getAttribute(k) as THREE.BufferAttribute; (to.array as Float32Array).set(g.getAttribute(k).array); to.needsUpdate = true; } g.dispose(); }
    const p = g.getAttribute('position'), prev = new V(); const row = 54 * 8; for (let i = 0; i < 7; i++) prev.add(new V().fromBufferAttribute(p, row + i)); prev.divideScalar(7);
    this.claw.position.copy(this.tip); this.claw.quaternion.setFromUnitVectors(new V(0, 1, 0), this.tip.clone().sub(prev).normalize());
    if (!dt) g.dispose();
  }
}

export function harvester() {
  const g = new THREE.Group(), body = toon({ map: panels(4), rim: 0 }), slab = toon({ map: panels(2), rim: 0 }), dark = flat('#7a4030'), cream = flat('#ead6c4');
  box(g, slab, 331, 406, 483, 428, 1.25); box(g, body, 336, 428, 494, 466, 1.05); box(g, dark, 350, 462, 480, 480, 0.8); box(g, slab, 318, 436, 340, 460, 0.9);
  box(g, flat('#d98a50'), 402, 424, 452, 468, 1.16); for (const x of [414, 440]) add(g, new THREE.CylinderGeometry(len(9), len(9), 1.24, 18).rotateX(Math.PI / 2), dark, at(x, 452));
  // Column, yoke and rotating head
  add(g, new THREE.CylinderGeometry(len(35), len(42), len(12), 28), cream, at(398, 404)); add(g, new THREE.CylinderGeometry(len(12), len(14), len(92), 18), toon({ color: '#dcb7a0', rim: 0.2 }), at(398, 352));
  link(g, [398, 330], [377, 312], 9, 0.1, '#cfa892'); link(g, [398, 330], [420, 312], 9, 0.1, '#cfa892'); add(g, new THREE.CylinderGeometry(len(26), len(16), len(14), 20), flat('#8a4a34'), at(398, 311));
  const head = new THREE.Group(); head.position.copy(at(398, 292)); g.add(head);
  add(head, new THREE.CylinderGeometry(len(62), len(58), len(20), 40), toon({ map: panels(1), rim: 0 }), new V());
  const led = toon({ color: '#dffcff', emissive: '#7fe6ff', glow: 0.7 }); for (const [r, y] of [[66, 11], [62, -11]]) add(head, new THREE.CylinderGeometry(len(r), len(r), len(3.4), 40), led, new V(0, len(y), 0));
  const solar = paint(512, 128, (c, r) => { c.fillStyle = '#2b6fae'; c.fillRect(0, 0, 512, 128); for (let i = 0; i < 60; i++) { c.fillStyle = r.pick(['#1f5592', '#3f8fcc', '#2a7dbd', '#68b2dd']); c.fillRect(r.int(0, 31) * 16, r.int(0, 7) * 16, 15, 15); } c.fillStyle = '#e2c04a'; for (let i = 0; i < 9; i++) { const x = r.range(0, 512), y = r.range(20, 110); c.beginPath(); for (let k = 0; k < 9; k++) c.lineTo(x + Math.cos(k * 0.7) * r.range(14, 42), y + Math.sin(k * 0.7) * r.range(6, 20)); c.fill(); } });
  add(head, new THREE.SphereGeometry(len(52), 32, 12, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 0.42, 1), toon({ map: solar, rim: 0.2 }), new V(0, len(12), 0)); add(head, new THREE.CylinderGeometry(len(8), len(6), len(12), 14).rotateX(Math.PI / 2), cream, at(398, 292).sub(head.position).add(new V(0, 0, len(60))));
  // Walking wheels
  link(g, [340, 446], [296, 455], 17, 0.55); link(g, [296, 455], [258, 478], 14, 0.55); wheel(g, 256, 480, 23, 0.55); link(g, [430, 462], [402, 478], 14, 0.6); wheel(g, 400, 480, 19, 0.6); link(g, [470, 452], [498, 466], 18, 0.55); link(g, [498, 466], [546, 456], 15, 0.55); wheel(g, 530, 490, 26, 0.45); link(g, [546, 456], [604, 490], 15, 0.5); link(g, [604, 490], [648, 482], 12, 0.5); wheel(g, 572, 484, 20, -0.3);
  // Operator's step and screen post
  box(g, slab, 498, 441, 560, 449, 0.8); link(g, [484, 440], [482, 372], 5, 0.1, '#6b4436'); link(g, [482, 378], [500, 370], 4, 0.1, '#6b4436');
  addOutlines(g, 0.013, INK);
  const ui = paint(128, 200, (c, r) => { c.fillStyle = '#4fc6ee'; c.globalAlpha = 0.55; c.fillRect(0, 0, 128, 200); c.globalAlpha = 1; c.strokeStyle = '#e8fdff'; c.lineWidth = 5; c.strokeRect(3, 3, 122, 194); c.fillStyle = '#e4fbff'; for (let i = 0; i < 8; i++) c.fillRect(16, 20 + i * 11, r.range(25, 95), 4); for (let i = 0; i < 6; i++) c.fillRect(18 + i * 16, 180 - r.range(18, 60), 10, 18); c.strokeRect(66, 112, 44, 34); });
  const holo = new THREE.Mesh(new THREE.PlaneGeometry(len(27), len(43)), new THREE.MeshBasicMaterial({ map: ui, transparent: true, opacity: 0.88, side: THREE.DoubleSide, depthWrite: false })); holo.position.copy(at(485, 339, 0.15)); holo.rotation.y = 0.35; g.add(holo);
  return { group: g, head, holo };
}

export const PILE = { x0: at(600, 0).x, x1: at(700, 0).x, y: at(0, 413).y };
export function wagon() {
  const g = new THREE.Group(), side = toon({ map: panels(3, 'DONATIONS'), rim: 0 }), plain = toon({ map: panels(3), rim: 0 }), trim = flat('#d98a50');
  box(g, side, 584, 413, 794, 470, 0.08, 0.55); box(g, plain, 584, 413, 794, 470, 0.08, -0.6); box(g, plain, 584, 413, 590, 470, 1.15); box(g, plain, 788, 413, 794, 470, 1.15); box(g, flat('#5b3024'), 588, 452, 790, 470, 1.1);
  for (const x of [587, 628, 738, 791]) box(g, trim, x - 4, 410, x + 4, 472, 0.07, 0.62); box(g, trim, 582, 409, 797, 415, 0.1, 0.6); box(g, trim, 582, 467, 797, 474, 0.1, 0.6);
  link(g, [650, 480], [690, 490], 13, 0.45); link(g, [715, 490], [770, 484], 15, 0.45); for (const x of [650, 700, 752]) wheel(g, x, 486, 17, 0.35);
  addOutlines(g, 0.013, INK); return g;
}

/** The collection truck. Its origin is on the ground under the middle of the bed, and it faces +X. */
export function truck() {
  const g = new THREE.Group(), teal = flat('#3d95a0'), dark = flat('#26454f'), cream = flat('#f3e6c8');
  const side = toon({ rim: 0, map: paint(1024, 340, (c, r) => {
    c.fillStyle = '#e9d9b2'; c.fillRect(0, 0, 1024, 340); for (let i = 0; i < 4; i++) { c.fillStyle = r.pick(['#efe1bd', '#e4d2a6', '#f4e8c9']); c.fillRect(0, i * 85, 1024, 80); c.fillStyle = '#a98f62'; c.fillRect(0, i * 85 + 80, 1024, 5); }
    c.fillStyle = '#3d95a0'; c.fillRect(0, 0, 1024, 26); c.fillRect(0, 314, 1024, 26); c.fillStyle = '#26454f'; c.font = '900 120px Impact, "Arial Narrow", sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.letterSpacing = '8px'; c.fillText('CITY FRUIT', 512, 172, 780);
  }) });
  const b = (m: THREE.Material, x: number, y: number, z: number, w: number, h: number, d: number) => add(g, new THREE.BoxGeometry(w, h, d), m, new V(x, y, z));
  b(dark, 0.6, 0.62, 0, 4.5, 0.22, 1.1); b(side, 0, 1.24, 0.66, 3, 0.96, 0.08); b(side, 0, 1.24, -0.66, 3, 0.96, 0.08); b(teal, -1.48, 1.24, 0, 0.08, 0.96, 1.3); b(teal, 1.48, 1.34, 0, 0.08, 1.16, 1.3); b(dark, 0, 1.2, 0, 2.9, 0.7, 1.24);
  for (const x of [-1.46, 0, 1.46]) b(teal, x, 1.24, 0.71, 0.09, 1.02, 0.06);
  b(teal, 2.1, 1.12, 0, 1.02, 0.95, 1.34); b(teal, 2.02, 1.86, 0, 0.86, 0.66, 1.26); b(cream, 2.02, 2.24, 0, 0.98, 0.12, 1.36); b(teal, 2.82, 0.96, 0, 0.5, 0.62, 1.2);
  b(flat('#bfeaf2'), 2.06, 1.86, 0.635, 0.6, 0.44, 0.03); b(flat('#bfeaf2'), 2.46, 1.86, 0, 0.03, 0.46, 1.1); b(cream, 2.1, 1.3, 0.68, 1.02, 0.08, 0.03); b(cream, 3.08, 0.74, 0, 0.08, 0.16, 1.3);
  add(g, new THREE.SphereGeometry(0.15, 16, 12), flat('#c58a62'), new V(2.1, 1.8, 0.56)); add(g, new THREE.SphereGeometry(0.17, 16, 8, 0, Math.PI * 2, 0, Math.PI / 2), flat('#e8564a'), new V(2.1, 1.84, 0.55));
  for (const z of [-0.42, 0.42]) add(g, new THREE.CylinderGeometry(0.11, 0.11, 0.06, 16).rotateZ(Math.PI / 2), toon({ color: '#fff6c8', emissive: '#ffe48a', glow: 0.6 }), new V(3.08, 1.04, z));
  for (const x of [-0.95, 0.1, 2.3]) for (const z of [-0.52, 0.6]) { const w = new THREE.Group(); w.position.set(x, 0.4, z); g.add(w); tyre(w, 0.4); }
  addOutlines(g, 0.014, INK); return g;
}
/** A wooden sign with a fruit and its name. */
export function sign(name: string, color: string) {
  const g = new THREE.Group(), wood = flat('#8a5a3a');
  const face = toon({ rim: 0, map: paint(320, 130, (c, r) => { c.fillStyle = '#d9a566'; c.fillRect(0, 0, 320, 130); c.fillStyle = '#c08a50'; for (let i = 0; i < 9; i++) c.fillRect(r.range(0, 260), r.range(0, 126), r.range(40, 120), 3); c.fillStyle = color; c.beginPath(); c.arc(54, 66, 30, 0, 7); c.fill(); c.lineWidth = 6; c.strokeStyle = '#3a221a'; c.stroke(); c.fillStyle = '#3a221a'; c.font = '900 56px "Arial Narrow", Arial, sans-serif'; c.textBaseline = 'middle'; c.fillText(name, 102, 69, 200); }) });
  add(g, new THREE.BoxGeometry(0.08, 1.1, 0.08), wood, new V(0, 0.55, -0.05)); add(g, new THREE.BoxGeometry(1.05, 0.43, 0.06), face, new V(0, 1.02, 0)); addOutlines(g, 0.011, INK); return g;
}

const still = (pose: NonNullable<Motion['keys']>[0][1]): Motion => ({ snap: 6, ease: ease.linear, keys: [[0, pose]] });
export function people() {
  const operator = new AnimeCharacter({ height: 1.6, skin: '#a86a48', eyes: '#5a3422', hair: { color: '#2b2024', style: 'long' }, outfit: { style: 'trousers', top: '#8ea6b8', bottom: '#8a5836', trim: '#7d4e30', legs: '#8a5836', shoes: '#c4d2dc' }, weapon: null, expression: 'smile', bulk: 1.06 });
  const j = operator.joints, brown = toon({ color: '#8a5836', rim: 0.2 }), extra: THREE.Object3D[] = [];
  const on = (p: THREE.Object3D, geo: THREE.BufferGeometry, m: THREE.Material, x: number, y: number, z: number) => { const h = new THREE.Group(); const o = new THREE.Mesh(geo, m); o.castShadow = true; o.position.set(x, y, z); h.add(o); p.add(h); extra.push(h); return o; };
  // Overalls: bib, straps, roomy trouser legs and a yellow cloth at the hip
  on(j.chest, new THREE.BoxGeometry(0.17, 0.17, 0.03), brown, 0, 0.03, 0.1); on(j.chest, new THREE.BoxGeometry(0.19, 0.12, 0.03), brown, 0, 0, -0.1); for (const s of [-1, 1]) { on(j.chest, new THREE.TorusGeometry(0.112, 0.016, 6, 16, Math.PI).scale(1, 1.05, 1).rotateY(Math.PI / 2), brown, s * 0.07, 0.09, 0); }
  for (const [u, k] of [[j.legL, j.kneeL], [j.legR, j.kneeR]]) { on(u, new THREE.CylinderGeometry(0.092, 0.098, 0.42, 14), brown, 0, -0.19, 0); on(k, new THREE.CylinderGeometry(0.098, 0.088, 0.3, 14), brown, 0, -0.13, 0); }
  on(j.hips, new THREE.BoxGeometry(0.03, 0.42, 0.13), toon({ map: paint(64, 192, (c) => { c.fillStyle = '#f2b632'; c.fillRect(0, 0, 64, 192); c.fillStyle = '#fff0b0'; for (let y = 8; y < 192; y += 26) for (let x = 6; x < 64; x += 22) { c.beginPath(); c.arc(x + ((y / 26) % 2) * 9, y, 5, 0, 7); c.fill(); } }) }), 0.13, -0.16, 0.06); on(j.elbowR, new THREE.BoxGeometry(0.16, 0.012, 0.24), flat('#f4f7f7'), -0.27, 0.04, 0.08);
  operator.anim.motions.operate = { snap: 5, cycle: (t) => ({ spine: [0.05 + Math.sin(t * 1.5) * 0.012, 0, 0], head: [-0.12 + Math.sin(t * 0.7) * 0.05, Math.sin(t * 0.4) * 0.12, 0], armL: [0.95, 0.3, 0.16], elbowL: 2.15 + Math.sin(t * 1.5) * 0.04, armR: [0.55, 0.1, 0.15], elbowR: 1.05, legL: [0.14, 0.05], legR: [-0.1, 0.05], kneeL: 0.1, kneeR: 0.12 }) };
  operator.object.position.copy(at(535, 441, 0.05)); operator.object.rotation.y = -1.2; operator.anim.play('operate');
  const sitter = (px: number, z: number, yaw: number, top: string, skin: string, hat: 'cap' | 'wrap', motion: Motion) => {
    const c = new AnimeCharacter({ height: 1.68, skin, eyes: '#4a2c1e', hair: { color: '#2a1e20', style: 'short' }, outfit: { style: 'trousers', top, bottom: '#3b3638', trim: top, legs: '#3b3638', shoes: '#4a3a36' }, weapon: null, bulk: 1.16, expression: 'smile' });
    c.anim.motions.sit = motion; c.anim.play('sit'); c.object.position.copy(at(px, 410, z)); c.object.position.y -= 0.86; c.object.rotation.y = yaw;
    const m = toon({ color: hat === 'cap' ? '#e8894a' : '#2f5f73', rim: 0.3 }); on(c.joints.head, new THREE.SphereGeometry(0.208, 22, 12, 0, Math.PI * 2, 0, Math.PI * 0.5).scale(1, hat === 'cap' ? 1.02 : 0.98, 1.05), m, 0, 0.155, -0.01);
    if (hat === 'cap') on(c.joints.head, new THREE.CylinderGeometry(0.15, 0.15, 0.018, 20).scale(1, 1, 1.05), m, 0, 0.16, 0.18); else on(c.joints.head, new THREE.SphereGeometry(0.06, 10, 8), m, 0, 0.13, -0.24);
    for (const [e, s] of [[c.joints.elbowL, 1], [c.joints.elbowR, -1]] as const) on(e, new THREE.CapsuleGeometry(0.05, 0.16, 4, 10).rotateZ(Math.PI / 2), toon({ color: skin, rim: 0.2 }), s * 0.115, 0, 0); // bare forearms
    return c;
  };
  const legs = { legL: [1.45, 0.25] as [number, number], legR: [1.45, 0.25] as [number, number], kneeL: 1.5, kneeR: 1.5 };
  const a = sitter(735, -0.05, -0.95, '#e9b7a4', '#a56a48', 'cap', { snap: 5, cycle: (t) => ({ ...legs, spine: [0.2 + Math.sin(t * 1.3) * 0.015, 0, 0], head: [0.02, 0.35 + Math.sin(t * 0.5) * 0.15, 0], armL: [0.55, 0.45, 0.1], armR: [0.55, 0.45, 0.1], elbowL: 0.95, elbowR: 0.95 }) });
  const b = sitter(785, 0.1, -1.25, '#3f6a88', '#8a5538', 'wrap', { ...still({ ...legs, spine: [0.32, 0, 0], head: [0, 0.15, 0], armL: [0.75, 0.4, 0.1], armR: [0.95, 0.35, 0.15], elbowL: 0.8, elbowR: 2.2 }) });
  for (const e of extra) addOutlines(e, 0.006, INK);
  return [operator, a, b];
}
