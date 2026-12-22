import * as THREE from 'three';
import { Component } from '../core/entity';

/** Turn rows of letters into a pixel-art texture. Each letter is looked up in `palette`; "." is transparent. */
export function pixelTexture(frames: string[][], palette: Record<string, string>): THREE.CanvasTexture {
  const h = Math.max(...frames.map((f) => f.length)), w = Math.max(...frames.flat().map((r) => r.length));
  const cv = document.createElement('canvas'); cv.width = w * frames.length; cv.height = h;
  const c = cv.getContext('2d')!;
  frames.forEach((f, i) => f.forEach((row, y) => [...row].forEach((ch, x) => {
    if (ch === '.' || ch === ' ') return;
    if (!palette[ch]) throw new Error(`Pixel art uses "${ch}", which is not in the palette.`);
    c.fillStyle = palette[ch]; c.fillRect(i * w + x, y, 1, 1);
  })));
  const t = new THREE.CanvasTexture(cv);
  t.colorSpace = THREE.SRGBColorSpace; t.magFilter = t.minFilter = THREE.NearestFilter; t.generateMipmaps = false;
  return t;
}

/** Flat sprite cut from a horizontal strip of frames. */
export function createSprite(texture: THREE.Texture, frames = 1, width = 1, height = 1): THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial> {
  const t = texture.clone(); t.repeat.x = 1 / frames; t.needsUpdate = true;
  return new THREE.Mesh(new THREE.PlaneGeometry(width, height), new THREE.MeshBasicMaterial({ map: t, transparent: true, alphaTest: 0.05, side: THREE.DoubleSide }));
}

/** Plays frame animations on a sprite: `{ run: { frames: [1, 2], fps: 10 } }`. */
export class SpriteAnimator<N extends string = string> extends Component {
  name: N; private t = 0;
  constructor(private mesh: THREE.Mesh<THREE.PlaneGeometry, THREE.MeshBasicMaterial>, private total: number, private anims: Record<N, { frames: number[]; fps?: number; loop?: boolean }>) { super(); this.name = Object.keys(anims)[0] as N; }
  play(n: N) { if (n !== this.name) { this.name = n; this.t = 0; } }
  override render(dt: number) {
    this.t += dt;
    const a = this.anims[this.name], i = Math.floor(this.t * (a.fps ?? 8));
    this.mesh.material.map!.offset.x = a.frames[a.loop === false ? Math.min(i, a.frames.length - 1) : i % a.frames.length] / this.total;
  }
}
