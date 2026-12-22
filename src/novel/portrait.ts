import { drawFeatures, shade, type Expression } from '../character/face';

export interface PortraitSpec {
  skin?: string; eyes?: string; hair?: string;
  style?: 'long' | 'short' | 'bob' | 'twintails' | 'spiky';
  outfit?: 'blazer' | 'sailor' | 'coat'; top?: string; accent?: string;
  /** Broader shoulders and slimmer eyes. */
  masculine?: boolean;
  glasses?: boolean; ribbon?: string; hairpin?: string;
}
type C = CanvasRenderingContext2D;
type Pt = [number, number];

/** Smooth closed or open shape through points; pairs marked sharp stay as corners. */
function blob(c: C, pts: Pt[], close = true) {
  c.beginPath();
  const n = pts.length, at = (i: number) => pts[close ? (i + n) % n : Math.max(0, Math.min(n - 1, i))];
  c.moveTo(...at(0));
  for (let i = 0; i < (close ? n : n - 1); i++) {
    const [a, b, d, e] = [at(i - 1), at(i), at(i + 1), at(i + 2)];
    c.bezierCurveTo(b[0] + (d[0] - a[0]) / 6, b[1] + (d[1] - a[1]) / 6, d[0] - (e[0] - b[0]) / 6, d[1] - (e[1] - b[1]) / 6, d[0], d[1]);
  }
  if (close) c.closePath();
}
/** A lock of hair: two curves meeting at a sharp tip. */
function lock(c: C, x0: number, x1: number, y: number, tx: number, ty: number, bend = 0) {
  c.moveTo(x0, y);
  c.bezierCurveTo(x0 + bend, y + (ty - y) * 0.45, tx + bend * 0.6 - (x1 - x0) * 0.18, y + (ty - y) * 0.75, tx, ty);
  c.bezierCurveTo(tx + bend * 0.5 + (x1 - x0) * 0.32, y + (ty - y) * 0.7, x1 + bend * 0.7, y + (ty - y) * 0.42, x1, y);
}

const W = 800, H = 1200, X = W / 2;
/** Paint a half-body anime portrait. Use your own images instead by giving the novel view an `image` function. */
export function drawPortrait(s: PortraitSpec, mood: Expression = 'neutral', talk = false): HTMLCanvasElement {
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H;
  const c = cv.getContext('2d')!;
  const skin = s.skin ?? '#ffe6d8', hair = s.hair ?? '#4a3f6b', top = s.top ?? '#34406b', accent = s.accent ?? '#e8476f', style = s.style ?? 'long';
  const line = '#3a2740', hairLine = shade(hair, -0.6), hairDark = shade(hair, -0.28), hairLight = shade(hair, 0.42), m = s.masculine ? 1.16 : 1;
  c.lineJoin = 'round'; c.lineCap = 'round'; c.lineWidth = 3.6;
  const paint = (fill: string | CanvasGradient, stroke: string | null = line) => { c.fillStyle = fill; c.fill(); if (stroke) { c.strokeStyle = stroke; c.stroke(); } };
  const hairFill = c.createLinearGradient(0, 160, 0, 900); hairFill.addColorStop(0, hair); hairFill.addColorStop(1, shade(hair, style === 'spiky' ? -0.1 : 0.14));

  // Hair behind the body
  if (style === 'long') {
    c.beginPath(); c.moveTo(X, 168);
    c.bezierCurveTo(X - 210, 168, X - 186, 420, X - 208, 640); c.bezierCurveTo(X - 218, 780, X - 236, 850, X - 190, 940);
    for (let i = 0; i < 6; i++) { const x = X - 190 + i * 64; c.quadraticCurveTo(x + 18, 905, x + 38, 945 + (i % 2) * 26); c.quadraticCurveTo(x + 54, 925, x + 64, 918); }
    c.bezierCurveTo(X + 246, 840, X + 214, 780, X + 208, 640); c.bezierCurveTo(X + 186, 420, X + 210, 168, X, 168); paint(shade(hair, -0.2), hairLine);
  } else if (style === 'twintails') for (const k of [-1, 1]) {
    c.beginPath(); c.moveTo(X + k * 118, 238); c.bezierCurveTo(X + k * 250, 220, X + k * 276, 420, X + k * 250, 610); c.bezierCurveTo(X + k * 240, 720, X + k * 262, 780, X + k * 218, 860);
    c.bezierCurveTo(X + k * 226, 780, X + k * 190, 740, X + k * 178, 800); c.bezierCurveTo(X + k * 150, 640, X + k * 196, 420, X + k * 118, 290); c.closePath(); paint(hairFill, hairLine);
    c.beginPath(); c.moveTo(X + k * 170, 300); c.bezierCurveTo(X + k * 222, 420, X + k * 212, 560, X + k * 208, 720); c.strokeStyle = hairDark; c.stroke();
  } else {
    const low = style === 'bob' ? 505 : 470;
    blob(c, [[X, 172], [X - 128, 215], [X - 156, 340], [X - (style === 'bob' ? 160 : 132), low - 30], [X - 90, low + 12], [X, low], [X + 90, low + 12], [X + (style === 'bob' ? 160 : 132), low - 30], [X + 156, 340], [X + 128, 215]]); paint(hairDark, hairLine);
  }

  // Neck
  c.beginPath(); c.moveTo(X - 36 * m, 430); c.lineTo(X - 37 * m, 525); c.quadraticCurveTo(X - 46, 562, X - 92, 578); c.lineTo(X, 700); c.lineTo(X + 92, 578); c.quadraticCurveTo(X + 46, 562, X + 37 * m, 525); c.lineTo(X + 36 * m, 430); c.closePath(); paint(skin);
  c.beginPath(); c.moveTo(X - 35 * m, 446); c.lineTo(X - 36 * m, 505); c.quadraticCurveTo(X + 4, 548, X + 36 * m, 488); c.lineTo(X + 35 * m, 446); c.closePath(); paint(shade(skin, -0.17), null);

  // Clothes
  const sh = 152 * m, body = () => {
    c.beginPath(); c.moveTo(X - 62, 556); c.bezierCurveTo(X - 100, 588, X - sh + 34, 584, X - sh, 628); c.bezierCurveTo(X - sh - 34, 690, X - sh - 40, 900, X - sh - 52, H + 5);
    c.lineTo(X + sh + 52, H + 5); c.bezierCurveTo(X + sh + 40, 900, X + sh + 34, 690, X + sh, 628); c.bezierCurveTo(X + sh - 34, 584, X + 100, 588, X + 62, 556);
    c.lineTo(X, 700); c.closePath();
  };
  body(); paint(top);
  c.save(); body(); c.clip();
  c.fillStyle = shade(top, -0.25);
  for (const k of [-1, 1]) { c.beginPath(); c.moveTo(X + k * (sh - 22), 735); c.bezierCurveTo(X + k * (sh - 48), 860, X + k * (sh - 66), 1000, X + k * (sh - 44), H); c.lineTo(X + k * (sh - 14), H); c.bezierCurveTo(X + k * (sh - 28), 1000, X + k * (sh - 14), 850, X + k * (sh - 22), 735); c.fill(); }
  c.strokeStyle = line; // inner arm lines
  for (const k of [-1, 1]) { c.beginPath(); c.moveTo(X + k * (sh - 24), 738); c.bezierCurveTo(X + k * (sh - 40), 850, X + k * (sh - 62), 960, X + k * (sh - 50), H); c.stroke(); }
  c.beginPath(); c.moveTo(X + 30, 700); c.quadraticCurveTo(X + 130, 860, X + 100, H); c.lineTo(X + 40, H); c.quadraticCurveTo(X + 70, 860, X + 6, 720); c.globalAlpha = 0.6; c.fill(); c.restore();
  const outfit = s.outfit ?? 'blazer';
  if (outfit === 'blazer') {
    c.beginPath(); c.moveTo(X - 60, 552); c.lineTo(X - 6, 850); c.lineTo(X + 6, 850); c.lineTo(X + 60, 552); c.lineTo(X, 640); c.closePath(); paint('#fbfaff');
    for (const k of [-1, 1]) { c.beginPath(); c.moveTo(X + k * 50, 532); c.lineTo(X + k * 74, 568); c.lineTo(X + k * 36, 648); c.lineTo(X, 606); c.closePath(); paint('#ffffff'); }
    for (const k of [-1, 1]) { c.beginPath(); c.moveTo(X + k * 74, 562); c.lineTo(X + k * 122, 632); c.lineTo(X + k * 90, 668); c.lineTo(X + k * 106, 690); c.lineTo(X + k * 4, 862); c.closePath(); paint(shade(top, 0.09)); }
    if (s.masculine) { c.beginPath(); c.moveTo(X - 15, 612); c.lineTo(X + 15, 612); c.lineTo(X + 11, 640); c.lineTo(X + 23, 806); c.lineTo(X, 836); c.lineTo(X - 23, 806); c.lineTo(X - 11, 640); c.closePath(); paint(accent); c.beginPath(); c.moveTo(X - 11, 640); c.lineTo(X + 11, 640); c.stroke(); }
    else bow(c, X, 632, 1, accent, paint);
    for (const y of [912, 1010]) { c.beginPath(); c.arc(X + 2, y, 9, 0, 7); paint('#e8c66a'); }
    c.beginPath(); c.moveTo(X + 2, 862); c.lineTo(X + 2, H); c.strokeStyle = line; c.stroke();
  } else if (outfit === 'sailor') {
    c.beginPath(); c.moveTo(X - 62, 552); c.bezierCurveTo(X - 100, 580, X - 150, 600, X - 142, 690); c.lineTo(X, 745); c.lineTo(X + 142, 690); c.bezierCurveTo(X + 150, 600, X + 100, 580, X + 62, 552); c.lineTo(X, 712); c.closePath(); paint(accent);
    c.beginPath(); c.moveTo(X - 126, 672); c.lineTo(X, 722); c.lineTo(X + 126, 672); c.strokeStyle = '#fff'; c.lineWidth = 5; c.stroke(); c.lineWidth = 3.6;
    bow(c, X, 740, 1.15, s.ribbon ?? '#e8476f', paint);
  } else {
    c.beginPath(); c.moveTo(X - 60, 548); c.lineTo(X, 760); c.lineTo(X + 60, 548); c.lineTo(X + 46, 585); c.lineTo(X, 640); c.lineTo(X - 46, 585); c.closePath(); paint('#2a2638');
    for (const k of [-1, 1]) { c.beginPath(); c.moveTo(X + k * 52, 505); c.bezierCurveTo(X + k * 96, 520, X + k * 118, 580, X + k * 112, 640); c.lineTo(X + k * 6, 800); c.lineTo(X + k * 4, 745); c.quadraticCurveTo(X + k * 66, 640, X + k * 52, 505); c.closePath(); paint(accent); }
    c.beginPath(); c.moveTo(X, 800); c.lineTo(X, H); c.strokeStyle = line; c.stroke();
  }
  if (style === 'long') for (const k of [-1, 1]) { // strands over the shoulders
    c.beginPath(); lock(c, X + k * 104, X + k * 158, 400, X + k * 128, 800, k * 34); paint(hairFill, hairLine);
  }

  // Ears, then face
  for (const k of [-1, 1]) { c.beginPath(); c.ellipse(X + k * 124, 372, 17, 29, k * -0.15, 0, 7); paint(skin); }
  const face = () => {
    const jaw = s.masculine ? 8 : 0;
    c.beginPath(); c.moveTo(X - 122, 300); c.bezierCurveTo(X - 126, 372, X - 116 - jaw, 410, X - 88 - jaw, 440); c.bezierCurveTo(X - 56, 472, X - 26, 492 + jaw, X, 496 + jaw);
    c.bezierCurveTo(X + 26, 492 + jaw, X + 56, 472, X + 88 + jaw, 440); c.bezierCurveTo(X + 116 + jaw, 410, X + 126, 372, X + 122, 300); c.bezierCurveTo(X + 120, 190, X - 120, 190, X - 122, 300); c.closePath();
  };
  face(); paint(skin);
  c.save(); face(); c.clip(); // shadow under the fringe
  c.fillStyle = shade(skin, -0.14); c.beginPath(); c.moveTo(X - 140, 180); c.lineTo(X - 140, 345); c.quadraticCurveTo(X - 92, 322, X - 70, 332); c.quadraticCurveTo(X, 300, X + 62, 334); c.quadraticCurveTo(X + 100, 318, X + 140, 350); c.lineTo(X + 140, 180); c.fill();
  c.restore();
  drawFeatures(c, X, 372, s.masculine ? 55 : 59, { eye: s.eyes ?? '#5b8cff', brow: hairLine, skin, gentle: !s.masculine }, mood, talk);
  if (s.glasses) { c.strokeStyle = '#2b2440'; c.lineWidth = 5; for (const k of [-1, 1]) { c.beginPath(); c.roundRect(X + k * 59 - 45, 334, 90, 78, 26); c.fillStyle = '#ffffff22'; c.fill(); c.stroke(); } c.beginPath(); c.moveTo(X - 14, 366); c.quadraticCurveTo(X, 356, X + 14, 366); c.stroke(); c.lineWidth = 3.6; }

  // Fringe and crown as one shape, so the outline reads as a single mass
  const spiky = style === 'spiky' || style === 'short';
  const fringe = () => {
    c.beginPath();
    if (spiky) {
      c.moveTo(X - 148, 400);
      // Uneven clumps swept to one side: [tip x, tip y, valley x, valley y]
      for (const [tx, ty, vx, vy] of [[-182, 388, -152, 326], [-206, 300, -156, 246], [-194, 172, -122, 184], [-112, 98, -62, 150], [4, 92, 36, 142], [142, 88, 104, 172], [206, 176, 146, 226], [212, 292, 154, 306], [186, 392, 148, 400]]) {
        c.quadraticCurveTo(X + tx * 0.86 + (vx - tx) * 0.1, Math.min(ty + 46, 372), X + tx, ty); c.quadraticCurveTo(X + (tx + vx) / 2 + 10, (ty + vy) / 2 - 8, X + vx, vy);
      }
    } else {
      c.moveTo(X - 146, 470); c.bezierCurveTo(X - 168, 380, X - 172, 160, X, 156); c.bezierCurveTo(X + 172, 160, X + 168, 380, X + 146, 470);
    }
    const tips: Pt[] = spiky ? [[X + 112, 330], [X + 74, 366], [X + 30, 318], [X - 14, 380], [X - 62, 326], [X - 104, 352], [X - 116, 318]] : [[X + 112, 336], [X + 76, 352], [X + 30, 326], [X - 6, 354], [X - 50, 330], [X - 86, 352], [X - 114, 326]];
    c.quadraticCurveTo(X + 118, 400, X + 121, 318);
    let px = X + 118;
    for (const [tx, ty] of tips) { const mid = (px + tx) / 2; c.quadraticCurveTo(mid + 10, ty - 46, tx, ty); const up = tx - 16; c.quadraticCurveTo(tx - 4, ty - 42, up, ty - 84); px = up; }
    c.quadraticCurveTo(X - 122, 330, X - 119, 372); c.quadraticCurveTo(X - 126, 420, spiky ? X - 148 : X - 146, spiky ? 400 : 470); c.closePath();
  };
  fringe(); paint(hairFill, hairLine);
  c.save(); fringe(); c.clip();
  c.fillStyle = hairLight; c.globalAlpha = 0.42; // the "angel ring" highlight
  for (let i = 0; i < 13; i++) { const u = i / 6 - 1, x = X + u * 132, y = 236 + u * u * 46; c.beginPath(); c.moveTo(x - 9, y); c.lineTo(x - 1, y - 13 - (i % 3) * 7); c.lineTo(x + 8, y); c.lineTo(x, y + 16 + (i % 2) * 14); c.fill(); }
  c.globalAlpha = 1; c.strokeStyle = hairDark; c.lineWidth = 2.6;
  for (const [a, b, d] of [[-6, -40, 300], [-10, -92, 292], [6, 40, 296], [12, 92, 300]]) { c.beginPath(); c.moveTo(X + a, 176); c.quadraticCurveTo(X + b, 200, X + b * 1.12, d); c.stroke(); }
  c.restore(); c.lineWidth = 3.6;
  if (!spiky) for (const k of [-1, 1]) { c.beginPath(); lock(c, X + k * 112, X + k * 150, 306, X + k * 124, style === 'bob' ? 510 : 560, k * 14); paint(hairFill, hairLine); }
  if (style === 'long' || style === 'bob') { c.beginPath(); c.moveTo(X + 6, 160); c.quadraticCurveTo(X + 34, 112, X + 72, 124); c.quadraticCurveTo(X + 38, 130, X + 22, 162); paint(hair, hairLine); }
  if (style === 'twintails') for (const k of [-1, 1]) bow(c, X + k * 134, 246, 0.72, s.ribbon ?? accent, paint);
  if (s.hairpin) { c.strokeStyle = s.hairpin; c.lineWidth = 8; for (const d of [0, 15]) { c.beginPath(); c.moveTo(X + 84, 268 + d); c.lineTo(X + 122, 280 + d); c.stroke(); } }
  return cv;
}
function bow(c: C, x: number, y: number, k: number, color: string, paint: (f: string) => void) {
  for (const s of [-1, 1]) {
    c.beginPath(); c.moveTo(x, y + 6 * k); c.lineTo(x + s * 40 * k, y + 98 * k); c.lineTo(x + s * 14 * k, y + 88 * k); c.closePath(); paint(shade(color, -0.12));
    c.beginPath(); c.moveTo(x, y); c.bezierCurveTo(x + s * 26 * k, y - 36 * k, x + s * 78 * k, y - 32 * k, x + s * 72 * k, y); c.bezierCurveTo(x + s * 76 * k, y + 32 * k, x + s * 26 * k, y + 28 * k, x, y); paint(color);
  }
  c.beginPath(); c.roundRect(x - 13 * k, y - 14 * k, 26 * k, 28 * k, 8 * k); paint(shade(color, 0.14));
}
