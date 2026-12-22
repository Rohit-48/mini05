import * as THREE from 'three';

/** A strip or tail that trails behind its anchor: ponytails, scarves, ribbons, fox tails. */
export class SpringStrand {
  readonly mesh: THREE.Mesh;
  private pts: THREE.Vector3[]; private old: THREE.Vector3[]; private first = true; private t = Math.random() * 9;
  private pos: THREE.BufferAttribute;
  constructor(private anchor: THREE.Object3D, material: THREE.Material, private o: {
    length: number; width: number; segments?: number;
    /** Thickness relative to width: 1 round, 0.15 ribbon. */
    flat?: number;
    /** Direction it leaves the anchor, in anchor space. */
    dir?: [number, number, number];
    stiffness?: number; gravity?: number; wind?: number;
    shape?: 'taper' | 'ribbon' | 'puff';
    /** Keep away from this point, usually the torso. */
    avoid?: { object: THREE.Object3D; radius: number };
  }) {
    const n = o.segments ?? 7, g = new THREE.BufferGeometry(), idx: number[] = [];
    this.pts = Array.from({ length: n + 1 }, () => new THREE.Vector3()); this.old = this.pts.map((p) => p.clone());
    this.pos = new THREE.BufferAttribute(new Float32Array((n + 1) * 6 * 3), 3); this.pos.setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.pos); g.setAttribute('normal', new THREE.BufferAttribute(new Float32Array((n + 1) * 18), 3));
    // Outlines read the same buffer, so they follow without extra work.
    g.setAttribute('outlineNormal', g.getAttribute('normal'));
    for (let i = 0; i < n; i++) for (let s = 0; s < 6; s++) { const m = (s + 1) % 6, b = i * 6; idx.push(b + s, b + 6 + s, b + m, b + m, b + 6 + s, b + 6 + m); }
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, material);
    this.mesh.frustumCulled = false; this.mesh.castShadow = true;
    // Vertices are written in world space, so the mesh itself must stay at the origin.
    const pin = function (this: THREE.Object3D) { this.matrixWorld.identity(); for (const c of this.children) c.matrixWorld.identity(); return true; };
    this.mesh.updateMatrixWorld = pin; this.mesh.updateWorldMatrix = pin;
    anchor.add(this.mesh);
  }
  update(dt: number) {
    if (dt <= 0) return;
    const { o, pts, old } = this, n = pts.length - 1, seg = o.length / n;
    this.t += dt;
    this.anchor.updateWorldMatrix(true, false);
    const root = new THREE.Vector3().setFromMatrixPosition(this.anchor.matrixWorld);
    const dir = new THREE.Vector3(...(o.dir ?? [0, -1, -0.3])).normalize().transformDirection(this.anchor.matrixWorld);
    if (this.first || root.distanceTo(pts[0]) > 3) { pts.forEach((p, i) => { p.copy(root).addScaledVector(dir, seg * i); old[i].copy(p); }); this.first = false; }
    const avoid = o.avoid && new THREE.Vector3().setFromMatrixPosition(o.avoid.object.matrixWorld);
    const step = Math.min(dt, 1 / 30), v = new THREE.Vector3();
    pts[0].copy(root);
    for (let i = 1; i <= n; i++) {
      v.copy(pts[i]).sub(old[i]).multiplyScalar(0.9); old[i].copy(pts[i]);
      pts[i].add(v); pts[i].y -= (o.gravity ?? 6) * step * step;
      const w = (o.wind ?? 0.6) * step * step * i; pts[i].x += Math.sin(this.t * 3 + i * 0.7) * w * 3; pts[i].z += Math.cos(this.t * 2.3 + i * 0.5) * w * 2;
      const k = (o.stiffness ?? 0.12) * (1 - i / (n + 2)); pts[i].lerp(v.copy(pts[i - 1]).addScaledVector(dir, seg), k);
      if (avoid && o.avoid) { v.copy(pts[i]).sub(avoid); v.y *= 0.3; if (v.length() < o.avoid.radius) pts[i].addScaledVector(v.normalize(), o.avoid.radius * 0.25); }
      pts[i].y = Math.max(0.03, pts[i].y);
      v.copy(pts[i]).sub(pts[i - 1]); const l = v.length() || 1e-4; pts[i].copy(pts[i - 1]).addScaledVector(v, seg / l);
    }
    this.write();
  }
  private write() {
    const { o, pts } = this, n = pts.length - 1, tan = new THREE.Vector3(), side = new THREE.Vector3(), nor = new THREE.Vector3();
    const right = new THREE.Vector3().setFromMatrixColumn(this.anchor.matrixWorld, 0), out = this.mesh.geometry.getAttribute('normal') as THREE.BufferAttribute;
    for (let i = 0; i <= n; i++) {
      const t = i / n;
      tan.copy(pts[Math.min(n, i + 1)]).sub(pts[Math.max(0, i - 1)]).normalize();
      side.copy(right).addScaledVector(tan, -right.dot(tan)).normalize(); nor.crossVectors(side, tan);
      const w = o.width * (o.shape === 'ribbon' ? 0.8 + t * 0.35 : o.shape === 'puff' ? Math.sin(Math.min(1, t * 0.86 + 0.1) * PI) ** 0.8 + 0.04 : Math.min(1, 0.55 + t * 3) * (1 - t) ** 0.6 + 0.02);
      for (let s = 0; s < 6; s++) {
        const a = (s / 6) * PI * 2, x = Math.cos(a), y = Math.sin(a), k = i * 6 + s, f = o.flat ?? 0.6;
        this.pos.setXYZ(k, pts[i].x + (side.x * x + nor.x * y * f) * w, pts[i].y + (side.y * x + nor.y * y * f) * w, pts[i].z + (side.z * x + nor.z * y * f) * w);
        const m = side.clone().multiplyScalar(x * f).addScaledVector(nor, y).normalize(); out.setXYZ(k, m.x, m.y, m.z);
      }
    }
    this.pos.needsUpdate = true; out.needsUpdate = true;
  }
}
const PI = Math.PI;
