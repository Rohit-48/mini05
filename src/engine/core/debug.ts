import * as THREE from 'three';
import type { Game } from './game';

/** Press F2 for frame rate, counts and collision boxes. */
export class DebugOverlay {
  on = false;
  private el = document.createElement('pre');
  private lines: THREE.LineSegments | null = null;
  constructor(private game: Game) {
    this.el.className = 'kz-debug'; this.el.hidden = true; game.el.append(this.el);
    window.addEventListener('keydown', (e) => { if (e.code === 'F2') { this.on = !this.on; this.el.hidden = !this.on; } });
  }
  tick() {
    if (!this.on) return;
    const g = this.game, s = g.scene, i = g.renderer?.info;
    this.el.textContent = `fps ${g.fps.toFixed(0)}\nentities ${s?.entities.length ?? 0}\nbodies ${s?.physics.bodies.length ?? 0}` +
      `\nparticles ${s?.fx.count ?? 0}\ntriangles ${i?.render.triangles ?? 0}\ntextures ${i?.memory.textures ?? 0}`;
  }
  draw() {
    const s = this.game.scene;
    if (this.lines && (!this.on || this.lines.parent !== s?.root)) { this.lines.removeFromParent(); this.lines.geometry.dispose(); this.lines = null; }
    if (!this.on || !s || !this.game.renderer) return;
    if (!this.lines) {
      this.lines = new THREE.LineSegments(new THREE.BufferGeometry(), new THREE.LineBasicMaterial({ vertexColors: true, depthTest: false }));
      this.lines.frustumCulled = false; this.lines.renderOrder = 999; s.root.add(this.lines);
    }
    const pos: number[] = [], col: number[] = [];
    const E = [0, 1, 1, 3, 3, 2, 2, 0, 4, 5, 5, 7, 7, 6, 6, 4, 0, 4, 1, 5, 2, 6, 3, 7];
    for (const b of s.physics.bodies.slice(0, 1500)) {
      const c = b.sensor ? [1, 0.8, 0] : b.type === 'static' ? [0.2, 0.6, 1] : [0.2, 1, 0.4];
      for (const k of E) {
        pos.push(b.pos.x + (k & 1 ? 1 : -1) * b.half.x, b.pos.y + (k & 2 ? 1 : -1) * b.half.y, b.pos.z + (k & 4 ? 1 : -1) * b.half.z);
        col.push(...c);
      }
    }
    this.lines.geometry.dispose();
    this.lines.geometry = new THREE.BufferGeometry();
    this.lines.geometry.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    this.lines.geometry.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  }
}
