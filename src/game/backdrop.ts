import { Rng, THREE } from 'kaze';
import { at } from './place';

/** Sky, clouds and the garden city, painted once onto a distant plane. */
export function backdrop() {
  const X0 = -400, X1 = 1400, Y0 = -260, Y1 = 600, S = 1.6, cv = document.createElement('canvas'); cv.width = (X1 - X0) * S; cv.height = (Y1 - Y0) * S;
  const c = cv.getContext('2d')!, r = new Rng(4); c.scale(S, S); c.translate(-X0, -Y0);
  const tmp = document.createElement('canvas'); tmp.width = cv.width; tmp.height = cv.height; const tc = tmp.getContext('2d')!; tc.scale(S, S); tc.translate(-X0, -Y0);
  const sky = c.createLinearGradient(0, Y0, 0, 420); sky.addColorStop(0, '#0b62bd'); sky.addColorStop(0.45, '#1b86dc'); sky.addColorStop(0.8, '#55b4ec'); sky.addColorStop(1, '#b4e2f2'); c.fillStyle = sky; c.fillRect(X0, Y0, X1 - X0, Y1 - Y0);
  // Clouds are stacked puffs, each lit from the upper left; lower puffs overlap the shaded undersides above them.
  const cloud = (puffs: [number, number, number][], detail: number) => {
    const all = puffs.flatMap(([x, y, q]) => [[x, y, q], ...Array.from({ length: detail }, () => { const a = r.range(0, 6.28), d = q * r.range(0.5, 0.95); return [x + Math.cos(a) * d, y + Math.sin(a) * d, q * r.range(0.2, 0.55)]; })]).sort((a, b) => a[1] - a[2] * 0.4 - b[1] + b[2] * 0.4);
    tc.clearRect(X0, Y0, X1 - X0, Y1 - Y0);
    for (const [x, y, q] of all) { const g = tc.createRadialGradient(x - q * 0.35, y - q * 0.5, q * 0.1, x - q * 0.1, y - q * 0.12, q * 1.12); g.addColorStop(0, '#fbf9ee'); g.addColorStop(0.45, '#f3f3ea'); g.addColorStop(0.78, '#e6ece8'); g.addColorStop(1, '#c3d6dd'); tc.fillStyle = g; tc.beginPath(); tc.arc(x, y, q, 0, 7); tc.fill(); }
    c.save(); c.filter = 'blur(4.5px)'; c.drawImage(tmp, X0, Y0, X1 - X0, Y1 - Y0); c.restore();
  };
  cloud([[690, -40, 105], [800, -10, 130], [930, 10, 140], [760, 100, 95], [860, 130, 125], [980, 140, 120], [1090, 60, 170], [690, 160, 62], [640, 205, 50], [730, 215, 66], [820, 235, 78], [940, 250, 90], [1060, 240, 110], [1220, 120, 180], [1330, 230, 120]], 14);
  cloud([[590, 268, 36], [635, 290, 44], [690, 330, 40], [780, 330, 60], [880, 340, 70], [560, 320, 40]], 10);
  cloud([[190, 40, 52], [250, 20, 44], [140, 75, 40], [60, 60, 60], [-80, 120, 120], [-230, 80, 130]], 12); cloud([[560, -8, 24], [598, -4, 20]], 6);
  const haze = (a: number) => { const g = c.createLinearGradient(0, 210, 0, 400); g.addColorStop(0, '#cdeaf000'); g.addColorStop(1, '#d6f0e4'); c.globalAlpha = a; c.fillStyle = g; c.fillRect(X0, 210, X1 - X0, 390); c.globalAlpha = 1; };
  // Distant blocks and domes
  for (let i = 0; i < 46; i++) { const x = r.range(X0, X1), w = r.range(12, 34), y = r.range(325, 366); c.fillStyle = r.pick(['#9fc0cf', '#b4d0d8', '#8db1c4', '#c4dadd']); c.fillRect(x, y, w, 120); c.fillStyle = '#ffffff55'; for (let k = y + 5; k < 400; k += 6) c.fillRect(x + 2, k, w - 4, 1.6); }
  for (const [x, y, w, h] of [[905, 372, 46, 70], [975, 372, 60, 104], [862, 372, 20, 98], [1090, 372, 70, 90]]) { const g = c.createLinearGradient(x - w, 0, x + w, 0); g.addColorStop(0, '#e9f4f4'); g.addColorStop(1, '#93b9cc'); c.fillStyle = g; c.beginPath(); c.ellipse(x, y, w, h, 0, Math.PI, 0); c.fill(); c.strokeStyle = '#ffffff88'; c.lineWidth = 1; for (let k = 0.25; k < 1; k += 0.25) { c.beginPath(); c.ellipse(x, y, w * k, h, 0, Math.PI, 0); c.stroke(); } }
  haze(0.75);
  // Terraced towers with gardens on every floor
  const tower = (x: number, y: number, w: number, bottom: number, step: number, light: string, dark: string) => {
    c.fillStyle = light; c.fillRect(x, y, w * 0.42, bottom - y); c.fillStyle = dark; c.fillRect(x + w * 0.42, y, w * 0.58, bottom - y);
    for (let k = y + 5; k < bottom; k += step) { c.fillStyle = '#3f7f86'; c.fillRect(x + 1, k, w - 2, step * 0.42); c.fillStyle = light; c.fillRect(x - 3, k + step * 0.42, w + 6, step * 0.24); for (let q = x - 3; q < x + w + 2; q += 3.4) { c.fillStyle = r.pick(['#6fae5a', '#4f9455', '#93c768', '#3d8053']); c.beginPath(); c.arc(q + r.next() * 2, k + step * 0.44, r.range(1.4, 3.1), 0, 7); c.fill(); } }
    for (let q = x; q < x + w; q += 4) { c.fillStyle = r.pick(['#5a9d55', '#7fbb60', '#428350']); c.beginPath(); c.arc(q, y - 1, r.range(3, 7), 0, 7); c.fill(); }
  };
  tower(612, 320, 40, 420, 8, '#b9d8d8', '#8cb8c2'); tower(716, 276, 61, 420, 9.5, '#dcebd2', '#a9cbb6'); tower(790, 250, 54, 420, 8.5, '#f3f2dc', '#bcd3c6'); c.fillStyle = '#eef0dc'; c.fillRect(803, 238, 28, 10); haze(0.4);
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4;
  const z = -45, a = at(X0, Y0, z), b = at(X1, Y1, z), m = new THREE.Mesh(new THREE.PlaneGeometry(b.x - a.x, a.y - b.y), new THREE.MeshBasicMaterial({ map: t })); m.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, z); return m;
}
