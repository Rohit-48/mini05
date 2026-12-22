import * as THREE from 'three';
import type { Scene } from '../core/scene';

export interface Tile { /** Frame in the tile strip. A function can pick one from the neighbours. */ frame: number | ((solidAbove: boolean, x: number, y: number) => number); solid?: boolean; oneWay?: boolean }

/** A level drawn with letters. One letter is one tile; letters without a tile definition become spawn points. */
export class Tilemap {
  readonly width: number; readonly height: number;
  /** Positions of the letters that are not tiles, for example `spawns.P[0]`. */
  readonly spawns: Record<string, { x: number; y: number }[]> = {};
  constructor(readonly rows: string[], private tiles: Record<string, Tile>) {
    this.height = rows.length; this.width = Math.max(...rows.map((r) => r.length));
    rows.forEach((r, y) => [...r].forEach((ch, x) => { if (ch !== ' ' && ch !== '.' && !tiles[ch]) (this.spawns[ch] ??= []).push(this.world(x, y)); }));
  }
  /** Centre of a tile. Row 0 is the top row of the level. */
  world(col: number, row: number) { return { x: col + 0.5, y: this.height - row - 0.5 }; }
  at(col: number, row: number): Tile | undefined { return this.tiles[this.rows[row]?.[col] ?? '']; }
  solidAt(x: number, y: number) { return !!this.at(Math.floor(x), this.height - 1 - Math.floor(y))?.solid; }

  /** Add the picture and the collision boxes to a scene. */
  build(scene: Scene, texture: THREE.Texture, frames: number, z = -1): THREE.Mesh {
    const pos: number[] = [], uv: number[] = [], idx: number[] = [];
    for (let row = 0; row < this.height; row++) {
      for (let col = 0; col < this.width; col++) {
        const t = this.at(col, row); if (!t) continue;
        const f = typeof t.frame === 'number' ? t.frame : t.frame(!!this.at(col, row - 1)?.solid, col, row), y = this.height - row, n = pos.length / 3, e = 0.002;
        pos.push(col, y - 1, 0, col + 1, y - 1, 0, col + 1, y, 0, col, y, 0); uv.push((f + e) / frames, 0, (f + 1 - e) / frames, 0, (f + 1 - e) / frames, 1, (f + e) / frames, 1); idx.push(n, n + 1, n + 2, n, n + 2, n + 3);
      }
      // Join neighbours into wide boxes: fewer bodies, and no seams to trip over.
      for (const kind of ['solid', 'oneWay'] as const) for (let col = 0; col < this.width; col++) {
        if (!this.at(col, row)?.[kind]) continue;
        const from = col; while (this.at(col + 1, row)?.[kind]) col++;
        const w = col - from + 1, h = kind === 'oneWay' ? 0.3 : 1;
        scene.physics.add({ type: 'static', x: from + w / 2, y: this.height - row - h / 2, w, h, oneWay: kind === 'oneWay' });
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map: texture, transparent: true, alphaTest: 0.05 })); m.position.z = z; scene.root.add(m); return m;
  }
}
