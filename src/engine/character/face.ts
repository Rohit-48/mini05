import * as THREE from 'three';

export type Expression = 'neutral' | 'smile' | 'happy' | 'angry' | 'sad' | 'surprised' | 'shy' | 'closed';

export interface FaceStyle { eye: string; brow: string; skin: string; blush?: string; gentle?: boolean }

type Ctx = CanvasRenderingContext2D;
const shade = (hex: string, k: number) => `#${new THREE.Color(hex).lerp(new THREE.Color(k < 0 ? '#1a1030' : '#ffffff'), Math.abs(k)).getHexString()}`;
export { shade };

/** One anime eye centred on (x, y). `side` is -1 for the eye on the left of the picture. */
export function drawEye(c: Ctx, x: number, y: number, w: number, hgt: number, side: number, s: FaceStyle, e: Expression) {
  const lash = '#2a1a33';
  c.save(); c.translate(x, y); c.scale(side, 1); // draw with +x pointing to the outer corner
  c.lineCap = 'round'; c.lineJoin = 'round';
  if (e === 'closed' || e === 'happy') {
    const up = e === 'happy' ? -1 : 1;
    c.strokeStyle = lash; c.lineWidth = hgt * 0.12;
    c.beginPath(); c.moveTo(-w * 0.5, hgt * 0.1 * -up); c.quadraticCurveTo(0, hgt * 0.42 * up, w * 0.55, hgt * 0.02); c.stroke();
    c.lineWidth = hgt * 0.06; c.beginPath(); c.moveTo(w * 0.5, 0); c.lineTo(w * 0.68, hgt * 0.1 * up); c.stroke();
    c.restore(); return;
  }
  const open = e === 'surprised' ? 1.14 : e === 'angry' ? 0.84 : e === 'sad' || e === 'shy' ? 0.88 : 1;
  const H = hgt * open, tilt = e === 'angry' ? -0.12 : e === 'sad' ? 0.1 : s.gentle ? 0.03 : -0.05;
  const shape = () => {
    c.beginPath(); c.moveTo(-w * 0.5, H * 0.02);
    c.bezierCurveTo(-w * 0.36, -H * 0.56, w * 0.3, -H * 0.66, w * 0.54, H * (tilt - 0.08));
    c.bezierCurveTo(w * 0.52, H * 0.4, w * 0.2, H * 0.53, -w * 0.06, H * 0.51);
    c.bezierCurveTo(-w * 0.34, H * 0.49, -w * 0.48, H * 0.3, -w * 0.5, H * 0.02); c.closePath();
  };
  c.save(); shape(); c.fillStyle = '#fffdfd'; c.fill(); c.clip();
  const ir = e === 'surprised' ? 0.3 : 0.37;
  const g = c.createLinearGradient(0, -H * 0.5, 0, H * 0.5);
  g.addColorStop(0, shade(s.eye, -0.72)); g.addColorStop(0.42, s.eye); g.addColorStop(1, shade(s.eye, 0.62));
  c.fillStyle = g; c.beginPath(); c.ellipse(-w * 0.02, 0, w * ir, H * (ir + 0.13), 0, 0, 7); c.fill();
  c.strokeStyle = shade(s.eye, -0.7); c.lineWidth = w * 0.035; c.stroke();
  c.fillStyle = shade(s.eye, -0.85); c.beginPath(); c.ellipse(-w * 0.02, -H * 0.02, w * 0.14, H * 0.2, 0, 0, 7); c.fill();
  c.fillStyle = shade(s.eye, 0.75); c.globalAlpha = 0.75; c.beginPath(); c.ellipse(-w * 0.02, H * 0.34, w * 0.2, H * 0.09, 0, 0, 7); c.fill(); c.globalAlpha = 1;
  c.fillStyle = '#3b2a5c55'; c.fillRect(-w, -H * 0.62, w * 2, H * 0.24); // shadow cast by the lid
  c.restore();
  c.fillStyle = '#fff'; // highlights always sit on the same side, so undo the mirroring
  c.beginPath(); c.ellipse(-w * 0.02 - side * w * 0.14, -H * 0.2, w * 0.105, H * 0.125, 0, 0, 7); c.fill();
  c.beginPath(); c.ellipse(-w * 0.02 + side * w * 0.15, H * 0.2, w * 0.05, H * 0.06, 0, 0, 7); c.fill();
  c.fillStyle = lash; // upper lash as a filled wedge
  c.beginPath(); c.moveTo(-w * 0.54, H * 0.06);
  c.bezierCurveTo(-w * 0.38, -H * 0.62, w * 0.3, -H * 0.74, w * 0.6, H * (tilt - 0.1));
  c.lineTo(w * 0.74, H * (tilt - 0.17)); c.lineTo(w * 0.63, H * (tilt + 0.1));
  c.bezierCurveTo(w * 0.3, -H * 0.5, -w * 0.3, -H * 0.46, -w * 0.54, H * 0.06); c.fill();
  c.strokeStyle = shade(s.skin, -0.45); c.lineWidth = H * 0.03;
  c.beginPath(); c.moveTo(-w * 0.32, -H * 0.62); c.quadraticCurveTo(w * 0.1, -H * 0.84, w * 0.5, -H * 0.45); c.stroke();
  c.strokeStyle = lash; c.lineWidth = H * 0.04; c.beginPath(); c.moveTo(w * 0.42, H * 0.36); c.quadraticCurveTo(w * 0.2, H * 0.54, -w * 0.1, H * 0.53); c.stroke();
  c.restore();
}

/** Eyes, brows, nose, mouth and blush. `u` is the distance from the centre line to each eye. */
export function drawFeatures(c: Ctx, cx: number, eyeY: number, u: number, s: FaceStyle, e: Expression, talk = false) {
  const w = u * 1.12, H = u * 1.18;
  if (e === 'shy' || e === 'happy' || s.blush) {
    c.save(); c.globalAlpha = e === 'shy' ? 0.62 : 0.32;
    for (const k of [-1, 1]) {
      const g = c.createRadialGradient(cx + k * u * 1.22, eyeY + H * 0.82, 0, cx + k * u * 1.22, eyeY + H * 0.82, u * 0.62);
      g.addColorStop(0, s.blush ?? '#ff7d9a'); g.addColorStop(1, '#ff7d9a00'); c.fillStyle = g;
      c.beginPath(); c.ellipse(cx + k * u * 1.22, eyeY + H * 0.82, u * 0.6, u * 0.34, 0, 0, 7); c.fill();
    }
    c.restore();
  }
  for (const k of [-1, 1]) {
    drawEye(c, cx + k * u, eyeY, w, H, k, s, e);
    const lift = e === 'surprised' ? -0.2 : e === 'angry' ? 0.12 : 0, inner = e === 'angry' ? 0.24 : e === 'sad' || e === 'shy' ? -0.2 : 0.02, outer = e === 'angry' ? -0.12 : e === 'sad' || e === 'shy' ? 0.1 : 0;
    c.strokeStyle = s.brow; c.lineCap = 'round'; c.lineWidth = u * (s.gentle ? 0.085 : 0.12);
    c.beginPath(); c.moveTo(cx + k * u * 0.5, eyeY - H * (0.9 - lift - inner)); c.quadraticCurveTo(cx + k * u * 1.05, eyeY - H * (1.08 - lift), cx + k * u * 1.6, eyeY - H * (0.84 - lift - outer)); c.stroke();
  }
  c.strokeStyle = shade(s.skin, -0.42); c.lineWidth = u * 0.045; // nose
  c.beginPath(); c.moveTo(cx - u * 0.02, eyeY + H * 0.86); c.lineTo(cx + u * 0.07, eyeY + H * 0.95); c.stroke();
  const my = eyeY + H * 1.38; // mouth
  c.strokeStyle = '#7a3040'; c.lineWidth = u * 0.065; c.fillStyle = '#b8455a';
  c.beginPath();
  if (talk || e === 'happy' || e === 'surprised') {
    if (e === 'surprised') c.ellipse(cx, my + u * 0.05, u * 0.16, u * 0.22, 0, 0, 7);
    else if (e === 'angry' || e === 'sad') { c.moveTo(cx - u * 0.3, my + u * 0.16); c.quadraticCurveTo(cx, my - u * 0.22, cx + u * 0.3, my + u * 0.16); c.quadraticCurveTo(cx, my + u * 0.1, cx - u * 0.3, my + u * 0.16); }
    else { c.moveTo(cx - u * 0.36, my - u * 0.08); c.quadraticCurveTo(cx, my + u * 0.06, cx + u * 0.36, my - u * 0.08); c.quadraticCurveTo(cx + u * 0.16, my + u * 0.42, cx, my + u * 0.4); c.quadraticCurveTo(cx - u * 0.16, my + u * 0.42, cx - u * 0.36, my - u * 0.08); }
    c.closePath(); c.fill(); c.stroke();
  } else {
    const bend = e === 'smile' || e === 'shy' ? 0.16 : e === 'angry' || e === 'sad' ? -0.15 : 0.05, mw = e === 'neutral' || e === 'closed' ? 0.22 : 0.32;
    c.moveTo(cx - u * mw, my - u * bend * 0.5); c.quadraticCurveTo(cx, my + u * bend, cx + u * mw, my - u * bend * 0.5); c.stroke();
  }
}

/** Face texture for the 3D head, projected from the front. */
export class FaceTexture {
  readonly texture: THREE.CanvasTexture;
  private c: Ctx; private now = '';
  constructor(private style: FaceStyle) {
    const cv = document.createElement('canvas'); cv.width = cv.height = 512;
    this.c = cv.getContext('2d')!;
    this.texture = new THREE.CanvasTexture(cv);
    this.texture.colorSpace = THREE.SRGBColorSpace; this.texture.anisotropy = 4;
    this.draw('neutral');
  }
  draw(e: Expression, talk = false) {
    if (this.now === e + talk) return;
    this.now = e + talk;
    this.c.fillStyle = this.style.skin; this.c.fillRect(0, 0, 512, 512);
    drawFeatures(this.c, 256, 292, 84, this.style, e, talk);
    this.texture.needsUpdate = true;
  }
}
