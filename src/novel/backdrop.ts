import { Rng } from '../core/math';
import { shade } from '../character/face';

export type TimeOfDay = 'day' | 'sunset' | 'night';
type C = CanvasRenderingContext2D;
const W = 1600, H = 900;
const skies: Record<TimeOfDay, [string, string, string, string, string]> = { // top, middle, horizon, cloud light, cloud shade
  day: ['#2b7fe3', '#6fbcff', '#dff4ff', '#ffffff', '#b5cdf3'],
  sunset: ['#4a3f92', '#e8688f', '#ffc98a', '#ffd9b0', '#b85f93'],
  night: ['#0c1033', '#1f2a66', '#4a4f96', '#3b4684', '#262e66'],
};
/** Colour wash that ties the scenery to the time of day. */
const washes: Record<TimeOfDay, [string, number]> = { day: ['#fff', 0], sunset: ['#ff8a5c', 0.3], night: ['#141a4a', 0.58] };

function sky(c: C, t: TimeOfDay, y1: number, seed = 3) {
  const [a, b, d, lit, dark] = skies[t], g = c.createLinearGradient(0, 0, 0, y1), r = new Rng(seed);
  g.addColorStop(0, a); g.addColorStop(0.55, b); g.addColorStop(1, d); c.fillStyle = g; c.fillRect(0, 0, W, y1);
  if (t === 'night') { for (let i = 0; i < 220; i++) { c.fillStyle = `rgba(255,255,255,${r.range(0.2, 0.95)})`; c.fillRect(r.range(0, W), r.range(0, y1 * 0.8), r.range(1, 3), r.range(1, 3)); } c.fillStyle = '#fff6d8'; c.beginPath(); c.arc(1240, 150, 54, 0, 7); c.fill(); }
  for (let k = 0; k < 5; k++) { // towering summer clouds: shaded puffs, then lit puffs shifted up
    const x = r.range(0, W), y = y1 * r.range(0.5, 0.95), s = r.range(0.7, 1.5), puffs = Array.from({ length: 16 }, () => [r.range(-190, 190), r.range(-105, 10), r.range(34, 78)]);
    for (const [col, dy, m] of [[dark, 12, 1], [lit, -8, 0.88]] as const) { c.fillStyle = col; c.beginPath(); for (const [px, py, pr] of puffs) { const h = py * (1 - Math.abs(px) / 260); c.moveTo(x + px * s + pr * m * s, y + h * s + dy); c.arc(x + px * s, y + h * s + dy, pr * m * s * (1 - Math.abs(px) / 420), 0, 7); } c.fill(); }
  }
}
function city(c: C, t: TimeOfDay, base: number, seed: number, tall: number, col: string) {
  const r = new Rng(seed);
  for (let x = -20; x < W; ) {
    const w = r.range(60, 150), h = r.range(0.35, 1) * tall; c.fillStyle = col; c.fillRect(x, base - h, w, h + 5);
    for (let i = 10; i < w - 14; i += 22) for (let j = 14; j < h - 10; j += 26) if (r.chance(0.6)) { c.fillStyle = t === 'day' ? '#ffffff55' : r.chance(0.55) ? '#ffe08acc' : '#ffffff18'; c.fillRect(x + i, base - h + j, 11, 13); }
    x += w + r.range(-4, 18);
  }
}
const poly = (c: C, col: string | CanvasGradient, ...p: number[]) => { c.fillStyle = col; c.beginPath(); for (let i = 0; i < p.length; i += 2) c.lineTo(p[i], p[i + 1]); c.closePath(); c.fill(); };
const wash = (c: C, t: TimeOfDay, y = 0) => { const [col, a] = washes[t]; if (!a) return; c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = a; c.fillStyle = col; c.fillRect(0, y, W, H); c.restore(); };

const places: Record<string, (c: C, t: TimeOfDay) => void> = {
  sky: (c, t) => { sky(c, t, H, 9); },
  classroom: (c, t) => {
    sky(c, t, 560); city(c, t, 560, 4, 120, shade(skies[t][2], -0.28));
    const o = document.createElement('canvas'); o.width = W; o.height = H; const r = o.getContext('2d')!; // room on its own layer so the wash leaves the sky alone
    r.fillStyle = '#efe3cf'; r.fillRect(0, 0, W, H);
    poly(r, '#e2d2b8', 0, 0, W, 0, W, 60, 0, 60);
    poly(r, '#c99a68', 0, 640, W, 640, W, H, 0, H);
    r.strokeStyle = '#a87a4c'; r.lineWidth = 3; for (let i = -14; i < 30; i++) { r.beginPath(); r.moveTo(800 + (i - 8) * 74, 640); r.lineTo(800 + (i - 8) * 210, H); r.stroke(); }
    r.clearRect(90, 110, 1420, 420);
    r.fillStyle = '#f8f4ea'; for (let i = 0; i <= 4; i++) r.fillRect(80 + i * 355, 96, 22, 448); r.fillRect(80, 96, 1442, 20); r.fillRect(80, 530, 1442, 26); r.fillRect(80, 250, 1442, 9);
    r.fillStyle = '#d8c6a6'; r.fillRect(0, 556, W, 84); r.fillStyle = '#c2ad8a'; r.fillRect(0, 630, W, 12);
    for (const x of [70, 1450]) { r.fillStyle = '#fff6e0'; r.beginPath(); r.moveTo(x, 80); r.lineTo(x + 90, 80); r.quadraticCurveTo(x + 66, 320, x + 84, 560); r.lineTo(x + 6, 560); r.quadraticCurveTo(x + 26, 320, x, 80); r.fill(); r.strokeStyle = '#d9c6a0'; for (const k of [22, 44, 66]) { r.beginPath(); r.moveTo(x + k, 84); r.quadraticCurveTo(x + k, 320, x + k * 0.8 + 10, 556); r.stroke(); } }
    r.save(); r.globalAlpha = 0.34; for (let i = 0; i < 4; i++) poly(r, '#fff3c4', 130 + i * 355, 660, 420 + i * 355, 660, 300 + i * 400, H, -60 + i * 400, H); r.restore();
    for (const [y, s, n] of [[660, 0.72, 6], [760, 1.05, 5]] as const) for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * (W / n) - 95 * s; r.strokeStyle = '#6f7486'; r.lineWidth = 8 * s; for (const k of [14, 176]) { r.beginPath(); r.moveTo(x + k * s, y + 20 * s); r.lineTo(x + k * s, y + 150 * s); r.stroke(); }
      poly(r, '#dba868', x + 14 * s, y - 16 * s, x + 176 * s, y - 16 * s, x + 192 * s, y + 18 * s, x, y + 18 * s); r.fillStyle = '#b57f45'; r.fillRect(x, y + 18 * s, 192 * s, 12 * s);
    }
    wash(r, t); c.drawImage(o, 0, 0);
  },
  rooftop: (c, t) => {
    sky(c, t, 660, 5); city(c, t, 660, 8, 190, shade(skies[t][2], t === 'night' ? -0.35 : -0.22)); city(c, t, 670, 2, 110, shade(skies[t][1], -0.45));
    const g = c.createLinearGradient(0, 640, 0, H), k = t === 'night' ? ['#3a4070', '#262a52'] : t === 'sunset' ? ['#c98a8a', '#8a5a78'] : ['#c9d3de', '#94a3b8']; g.addColorStop(0, k[0]); g.addColorStop(1, k[1]); c.fillStyle = g; c.fillRect(0, 660, W, 240);
    c.strokeStyle = shade(k[1], -0.18); c.lineWidth = 3; for (let i = -10; i < 26; i++) { c.beginPath(); c.moveTo(800 + (i - 8) * 90, 672); c.lineTo(800 + (i - 8) * 260, H); c.stroke(); } for (const y of [705, 755, 830]) { c.beginPath(); c.moveTo(0, y); c.lineTo(W, y); c.stroke(); }
    const f = t === 'day' ? '#4e9a86' : t === 'sunset' ? '#5a3f68' : '#1b2148'; c.strokeStyle = f; c.lineWidth = 2; for (let x = -400; x < W + 400; x += 26) { c.beginPath(); c.moveTo(x, 672); c.lineTo(x + 330, 342); c.moveTo(x + 330, 672); c.lineTo(x, 342); c.stroke(); }
    c.fillStyle = f; for (let x = 40; x < W; x += 254) c.fillRect(x, 325, 13, 350); c.fillRect(0, 332, W, 13); c.fillRect(0, 655, W, 20);
  },
  street: (c, t) => {
    sky(c, t, 560, 7); city(c, t, 540, 3, 170, shade(skies[t][2], -0.3));
    const lit = t !== 'day', win = lit ? '#ffd985' : '#bcdcf0';
    for (const s of [-1, 1]) for (let i = 0; i < 4; i++) { // shops in perspective
      const a = [0, 270, 460, 590][i], b = [270, 460, 590, 680][i], y0 = (x: number) => 40 + x * 0.55, y1 = (x: number) => 830 - x * 0.36, X = (x: number) => (s < 0 ? x : W - x);
      const wall = [['#d9b8a0', '#a8b8cc', '#cfc3a8', '#b7a5bd'], ['#b3c4b0', '#dcc0b0', '#a9b2c8', '#cdb9a2']][s < 0 ? 0 : 1][i], at = (x: number, k: number) => y0(x) + (y1(x) - y0(x)) * k;
      poly(c, wall, X(a), y0(a), X(b), y0(b), X(b), y1(b), X(a), y1(a)); wash(c, 'day');
      for (const [u, v] of [[0.12, 0.44], [0.56, 0.88]]) { const p = a + (b - a) * u, q = a + (b - a) * v; for (const [m, n] of [[0.1, 0.27], [0.34, 0.48]]) poly(c, win, X(p), at(p, m), X(q), at(q, m), X(q), at(q, n), X(p), at(p, n)); }
      poly(c, ['#d8506a', '#3f7fa8', '#e0a040', '#4f9a78'][i], X(a), at(a, 0.56), X(b), at(b, 0.56), X(b), at(b, 0.65), X(a), at(a, 0.65)); const p = a + (b - a) * 0.1, q = a + (b - a) * 0.9; poly(c, win, X(p), at(p, 0.69), X(q), at(q, 0.69), X(q), at(q, 0.96), X(p), at(p, 0.96));
    }
    poly(c, '#8f93a8', 680, 585, 920, 585, W + 200, H, -200, H); poly(c, '#b9b5bd', -200, H, 0, 830, 680, 585, 640, 640, 90, H); poly(c, '#b9b5bd', W + 200, H, W, 830, 920, 585, 960, 640, W - 90, H);
    for (let i = 0; i < 6; i++) { const y = 600 + i * i * 11, w = 6 + i * 6; poly(c, '#ffffffbb', 800 - w * 0.5, y, 800 + w * 0.5, y, 800 + w * 0.7, y + 6 + i * 7, 800 - w * 0.7, y + 6 + i * 7); }
    c.save(); c.globalCompositeOperation = 'multiply'; c.globalAlpha = washes[t][1]; c.fillStyle = washes[t][0]; c.fillRect(0, 0, W, H); c.restore();
    if (lit) { c.save(); c.globalCompositeOperation = 'screen'; for (const x of [150, 360, 1240, 1450]) { const g = c.createRadialGradient(x, 660, 0, x, 660, 250); g.addColorStop(0, '#ffb65c99'); g.addColorStop(1, '#ffb65c00'); c.fillStyle = g; c.fillRect(x - 250, 410, 500, 490); } c.restore(); }
    c.strokeStyle = '#2a2440'; c.lineWidth = 3; for (const y of [70, 105, 150]) { c.beginPath(); c.moveTo(0, y); c.quadraticCurveTo(700, y + 210, W, y + 30); c.stroke(); } c.fillStyle = '#2a2440'; c.fillRect(1130, 90, 16, 620); c.fillRect(1080, 130, 116, 9);
  },
};
export const backdropNames = Object.keys(places);
/** Paint a backdrop. Names are "place" or "place-time", for example "rooftop-sunset". */
export function drawBackdrop(name: string): HTMLCanvasElement {
  const [place, time = 'day'] = name.split('-');
  if (!places[place] || !(time in skies)) throw new Error(`There is no backdrop "${name}". Places: ${backdropNames.join(', ')}; times: ${Object.keys(skies).join(', ')}.`);
  const cv = document.createElement('canvas'); cv.width = W; cv.height = H; places[place](cv.getContext('2d')!, time as TimeOfDay); return cv;
}
