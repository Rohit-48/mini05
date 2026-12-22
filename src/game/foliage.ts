import { Rng, THREE, taper, toon } from 'kaze';
import { SUN, at, len } from './place';
import type { Kind } from './kinds';

const V = THREE.Vector3;
/** A curled, folded leaf growing along +Y. */
function leafShape(width: number, curl: number, segs = 5) {
  const p: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= segs; i++) {
    const t = i / segs, w = width * Math.sin(Math.PI * Math.min(1, t * 0.93 + 0.05)) ** 0.8 * (1 - t * 0.35), y = Math.sin(t * curl) / curl, z = (1 - Math.cos(t * curl)) / curl;
    p.push(-w, y, z + w * 0.35, 0, y, z, w, y, z + w * 0.35); uv.push(0, t, 0.5, t, 1, t);
    if (i < segs) for (const k of [0, 1]) { const a = i * 3 + k; idx.push(a, a + 1, a + 3, a + 1, a + 4, a + 3); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); return g;
}
export const wind = { value: 0 };
/** With a `span`, plants repeat endlessly around the camera, so a small patch covers any distance. */
function leafMaterial(sway: number, base: number, span: number) {
  return new THREE.ShaderMaterial({
    side: THREE.DoubleSide, uniforms: { time: wind, sway: { value: sway }, base: { value: base }, span: { value: span } },
    vertexShader: `uniform float time, sway, span; varying vec2 vUv; varying vec3 vC;
      void main(){ vUv = uv; vC = instanceColor; vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vec3 o = (modelMatrix * instanceMatrix * vec4(0.,0.,0.,1.)).xyz;
        if (span > 0.0) { float s = floor((cameraPosition.x - o.x) / span + 0.5) * span; w.x += s; o.x += s; }
        float g = sin(time * 1.3 + o.x * 0.9 + o.y * 0.4) * 0.6 + sin(time * 3.1 + o.x * 5.0 + o.z * 3.0) * 0.4; w.x += g * sway * uv.y * uv.y; w.y += g * sway * 0.3 * uv.y; gl_Position = projectionMatrix * viewMatrix * w; }`,
    fragmentShader: `uniform float base; varying vec2 vUv; varying vec3 vC;
      void main(){ float half_ = step(0.5, vUv.x); vec3 c = vC * mix(0.76, 1.1, half_); c *= mix(base, 1.12, smoothstep(0.0, 0.7, vUv.y)); c = mix(c, vC * 1.45, (1.0 - smoothstep(0.015, 0.05, abs(vUv.x - 0.5))) * 0.45); gl_FragColor = vec4(c, 1.0); }`,
  });
}
interface Leaf { p: THREE.Vector3; dir: THREE.Vector3; size: number; color: THREE.Color }
function leaves(list: Leaf[], width: number, curl: number, sway: number, rng: Rng, base = 0.55, turn = Math.PI, segs = 5, span = 0) {
  const m = new THREE.InstancedMesh(leafShape(width, curl, segs), leafMaterial(sway, base, span), list.length), q = new THREE.Quaternion(), twist = new THREE.Quaternion(), up = new V(0, 1, 0), mat = new THREE.Matrix4(), basis = new THREE.Matrix4(), side = new V(), face = new V();
  list.forEach((l, i) => { /* Blades face the camera, turned by up to `turn`. */ l.dir.normalize(); side.crossVectors(l.dir, face.set(0, 0, 1)).normalize(); face.crossVectors(side, l.dir); q.setFromRotationMatrix(basis.makeBasis(side, l.dir, face)); twist.setFromAxisAngle(up, rng.range(-turn, turn)); m.setMatrixAt(i, mat.compose(l.p, q.multiply(twist), new V(l.size, l.size, l.size))); m.setColorAt(i, l.color); });
  m.frustumCulled = false; m.computeBoundingSphere(); return m;
}
const mix = (stops: string[], t: number) => { const k = Math.max(0, Math.min(0.999, t)) * (stops.length - 1), i = Math.floor(k); return new THREE.Color(stops[i]).lerp(new THREE.Color(stops[i + 1]), k - i); };

/** Leafy masses given as [x, y, radius] on the picture. */
export function canopy(clumps: [number, number, number][], z: number, o: { per: number; leaf: number; tones: string[]; core: string; seed: number; depth?: number; lift?: (x: number, y: number) => number; shadow?: boolean }) {
  const rng = new Rng(o.seed), g = new THREE.Group(), list: Leaf[] = [], core = new THREE.MeshBasicMaterial({ color: o.core });
  for (const [px, py, r] of clumps) {
    const cz = z + rng.range(-0.5, 0.5) * (o.depth ?? 1), c = at(px, py, cz), R = len(r, cz), blob = new THREE.Mesh(new THREE.IcosahedronGeometry(R * 0.86, 2).scale(1, 1, 0.7), core);
    blob.position.copy(c); blob.castShadow = !!o.shadow; g.add(blob);
    for (let i = 0; i < o.per * (r / 60) ** 2; i++) {
      const n = new V(rng.range(-1, 1), rng.range(-1, 1), rng.range(-0.25, 1)).normalize(), s = rng.range(0.82, 1.06), p = new V(n.x * R * s, n.y * R * s, n.z * R * 0.72 * s).add(c);
      // Leaves in the same small patch share a tone, which reads as brush strokes.
      const patch = Math.sin(p.x * 5.1 + p.z * 3) * Math.sin(p.y * 6.3 + 1.7) * 0.14;
      const t = 0.25 + n.dot(SUN) * 0.5 + patch * 1.3 + rng.range(-0.09, 0.09) + (o.lift?.(px, py) ?? 0);
      list.push({ p, dir: new V(n.x * 0.9 + rng.range(-0.4, 0.4), n.y * 0.5 - 0.35 + rng.range(-0.25, 0.25), n.z * 0.7 + 0.2), size: o.leaf * rng.range(0.7, 1.25), color: mix(o.tones, t) });
    }
  }
  const m = leaves(list, 0.13, 1.7, 0.05, rng, 0.5, 1.1, 4); m.castShadow = !!o.shadow; g.add(m); return g;
}

/** Large dark branches close to the camera that frame the picture. */
export function framing() {
  const g = new THREE.Group(), rng = new Rng(21), z = 7.5, bark = toon({ color: '#3f2a30', rim: 0.2, rimColor: '#c98a5c' }), list: Leaf[] = [], tones = ['#071d1f', '#0c2f2c', '#17483a', '#2f6a3f', '#7fa648'];
  const branch = (pts: [number, number][], r: number) => { const m = new THREE.Mesh(taper(pts.map(([x, y], i) => at(x, y, z - i * 0.15)), len(r, z), { segments: 18, sides: 8, tip: 0.22 }), bark); g.add(m); };
  const spray = (px: number, py: number, n: number, size: number, aim: [number, number], spread: number, light = 0.25) => { for (let i = 0; i < n; i++) list.push({ p: at(px + rng.range(-22, 22), py + rng.range(-14, 14), z + rng.range(-0.3, 0.5)), dir: new V(aim[0] + rng.range(-spread, spread), aim[1] + rng.range(-spread, spread) * 0.7, rng.range(-0.1, 0.5)), size: len(size, z) * rng.range(0.75, 1.2), color: mix(tones, light + rng.range(-0.22, 0.3)) }); };
  branch([[-30, 250], [60, 190], [130, 140], [215, 100], [262, 50], [318, -25]], 23); branch([[60, 190], [70, 90], [110, 30], [135, -30]], 15); branch([[190, 112], [196, 60], [214, 20], [206, -30]], 10); branch([[-30, 90], [30, 60], [60, -20]], 16);
  for (const [x, y, n] of [[10, 150, 12], [30, 230, 14], [60, 300, 12], [20, 340, 12], [95, 235, 9], [15, 60, 10], [60, 30, 9], [20, 420, 9]] as const) spray(x, y, n, 92, [0.35, -0.9], 0.75, 0.22);
  for (const [x, y, n] of [[300, 25, 8], [345, 40, 9], [395, 12, 11], [440, 20, 11], [478, 30, 9], [240, 5, 8], [170, 10, 7], [330, 80, 5]] as const) spray(x, y, n, 84, [0.1, -1], 0.7, 0.3);
  spray(220, 135, 5, 58, [0.6, -0.5], 0.7, 0.35);
  // Right-hand sprays
  branch([[1040, -20], [960, 22], [905, 42]], 9); branch([[1050, 260], [985, 285], [930, 322], [895, 350]], 8); branch([[1040, 215], [960, 226], [915, 236]], 6);
  for (const [x, y, n, ax] of [[930, 38, 12, -0.5], [905, 50, 8, -0.9], [985, 30, 9, 0.1]] as const) spray(x, y, n, 96, [ax, -0.9], 0.5, 0.42);
  for (const [x, y, n, ax] of [[930, 235, 9, -0.6], [985, 226, 8, 0.1], [920, 325, 9, -0.7], [965, 298, 8, -0.1], [998, 330, 7, 0.2]] as const) spray(x, y, n, 78, [ax, -0.9], 0.5, 0.4);
  g.add(leaves(list, 0.155, 1.25, 0.045, rng, 0.8, 0.75, 7));
  for (const [x, y, r] of [[0, 110, 23], [40, 268, 19], [28, 455, 31], [914, 8, 31], [66, 150, 14]]) { const m = new THREE.Mesh(new THREE.SphereGeometry(len(r, z), 24, 18), toon({ color: '#8f3a2a', rim: 0.35, rimColor: '#ff9a4d' })); m.position.copy(at(x, y, z + 0.45)); g.add(m); }
  return g;
}

export function meadow() {
  const g = new THREE.Group(), rng = new Rng(8), far: Leaf[] = [], near: Leaf[] = [], blooms: THREE.Group[] = [], broad: Leaf[] = [];
  const blade = (list: Leaf[], x: number, z: number, h: number, tones: string[], t: number, lean = 0.28) => list.push({ p: new V(x, -0.05, z), dir: new V(rng.range(-lean, lean), 1, rng.range(-lean, lean)), size: h, color: mix(tones, t) });
  for (let i = 0; i < 7600; i++) { const z = rng.range(-9, 0.8); if (z > -3.8 && z < -2.2) continue; blade(far, rng.range(-14, 14), z, rng.range(0.12, 0.3), ['#7a9a2c', '#c9bf3a', '#f4dc5a'], rng.next() * 0.7 + (z < -1 ? 0.3 : 0)); }
  for (let i = 0; i < 5800; i++) { const z = rng.range(0.9, 6.6), k = (z - 0.9) / 5.7; blade(near, rng.range(-10, 10), z, rng.range(0.3, 0.58) + k * 0.52, k > 0.55 ? ['#06201c', '#0d332a', '#1c5238', '#3a7a3c'] : ['#10402c', '#23683a', '#4a9440', '#a3c64c'], rng.next()); }
  for (let i = 0; i < 60; i++) { const side = rng.next() ** 2, x = (rng.chance(0.6) ? -1 : 1) * (4.2 - side * 4); for (let k = 0; k < 3; k++) broad.push({ p: new V(x + rng.range(-0.08, 0.08), 0.1, rng.range(4.8, 7)), dir: new V(rng.range(-0.8, 0.8), 0.8, rng.range(-0.3, 0.3)), size: rng.range(0.4, 0.78), color: mix(['#0a2b26', '#15493a', '#2f7048'], rng.next()) }); }
  g.add(leaves(far, 0.03, 0.7, 0.03, rng, 0.8, 1, 2, 28), leaves(near, 0.024, 0.8, 0.09, rng, 0.35, 1, 4, 20), leaves(broad, 0.17, 0.8, 0.03, rng, 0.6, 0.8, 5, 12));
  // Flowers on thin stems
  const petal = new THREE.IcosahedronGeometry(1, 1), stem = new THREE.CylinderGeometry(0.006, 0.009, 1, 5).translate(0, -0.5, 0), stemMat = new THREE.MeshBasicMaterial({ color: '#2c6a3c' });
  const bloom = (px: number, py: number, z: number, r: number, color: string) => {
    const p = at(px, py, z), s = new THREE.Mesh(stem, stemMat), b = new THREE.Group(); blooms.push(b); g.add(b); s.position.copy(p); s.scale.y = p.y + 0.05; b.add(s);
    const mat = toon({ color, rim: 0.4, rimColor: '#ffffff' }); for (let i = 0; i < 7; i++) { const a = i * 0.9, m = new THREE.Mesh(petal, mat); m.position.set(p.x + (i ? Math.cos(a) * len(r, z) * 0.75 : 0), p.y + (i ? Math.sin(a) * len(r, z) * 0.75 : 0), z); m.scale.setScalar(len(r, z) * 0.52); b.add(m); }
  };
  for (const [x, y] of [[100, 422], [128, 431], [83, 497], [121, 509], [112, 526], [970, 422], [907, 477], [980, 505], [765, 490], [945, 523]]) bloom(x, y, 5.4, 7, '#9a86e8');
  for (const [x, y] of [[707, 488], [592, 548], [621, 535], [414, 553], [198, 541], [345, 505], [860, 548]]) bloom(x, y, 4.6, 6, '#ffd935');
  for (let i = 0; i < 10; i++) bloom(886 + Math.sin(i) * 3, 474 + i * 6, 5.2, 2.5 + i * 0.35, '#5a2f9a');
  return { group: g, blooms };
}
const CLUMPS: [number, number, number][] = [[190, 200, 75], [150, 270, 62], [240, 130, 70], [310, 90, 75], [390, 70, 72], [460, 60, 62], [510, 105, 60], [555, 130, 55], [570, 185, 50], [540, 225, 58], [470, 150, 78], [380, 160, 85], [290, 190, 85], [215, 290, 72], [300, 285, 80], [400, 255, 78], [480, 240, 70], [165, 340, 52], [235, 360, 50], [350, 340, 55], [520, 290, 45], [450, 320, 48], [430, 10, 45], [350, 25, 45]];
/** Move a point on the peach tree to the same place on another kind of tree. */
export const onTree = (k: Kind, x: number, y: number): [number, number] => [360 + (x - 360) * k.width, 480 + (y - 480) * k.height];
export function tree(k: Kind, seed: number) {
  const g = new THREE.Group(), rng = new Rng(seed * 31), vary = seed ? 13 : 0;
  g.add(trunk(k), canopy(CLUMPS.map(([x, y, r]) => { const [a, b] = onTree(k, x + rng.range(-vary, vary), y + rng.range(-vary, vary)); return [a, b, r * Math.min(1, k.height + 0.04)]; }), -1.5, {
    per: 330, leaf: k.leaf, seed: 3 + seed, depth: 0.7, shadow: true, core: k.core, tones: k.tones, lift: (x, y) => Math.max(-0.3, Math.min(0.3, (190 - y) / 420)) + (x > 230 && x < 520 ? 0.05 : -0.06),
  }));
  return g;
}
function trunk(k: Kind) {
  const g = new THREE.Group(), m = toon({ color: '#5d3a34', rim: 0.25, rimColor: '#e0a060' }), z = -1.3;
  const b = (r: number, ...p: [number, number][]) => { const o = new THREE.Mesh(taper(p.map(([x, y]) => at(...onTree(k, x, y), z)), len(r, z), { segments: 14, sides: 8, tip: 0.3 }), m); o.castShadow = o.receiveShadow = true; g.add(o); };
  b(30, [222, 500], [226, 465], [236, 425], [262, 380], [300, 330], [335, 270]); b(22, [224, 470], [200, 440], [172, 408], [120, 375]); b(18, [230, 445], [275, 425], [330, 405], [395, 330]); b(13, [226, 455], [205, 400], [190, 340]); b(12, [250, 440], [300, 432], [350, 432]);
  return g;
}
