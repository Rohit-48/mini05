import { Bar, Game, SaveStore, Scene, THREE, addOutlines, animeLights, clamp, damp, ease, h, rand, toon, type AnimeCharacter, type Track } from 'kaze';
import { DIST, EYE, FOV, SUN, at } from './place';
import { canopy, framing, meadow, onTree, tree, wind } from './foliage';
import { backdrop } from './backdrop';
import { Arm, PILE, harvester, people, sign, truck, wagon } from './machine';
import { GAP, KINDS, type Kind } from './kinds';

const V = THREE.Vector3;
const tune: Track = { bpm: 76, root: 62, chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 7]], wave: 'sine', vol: 0.9 };
/** Seconds between trucks, and how long the truck takes to drive up. */
const TRUCK_EVERY = 180, DRIVE_UP = 7;
const WAGON = 72, SPEED = 4.2, END = (KINDS.length - 1) * GAP, ROAD = -3;
/** How far the arms stretch to each side of the robot. */
const REACH = [at(60, 0).x, at(690, 0).x];
const SPOTS: [number, number][] = [[162, 187], [223, 224], [132, 273], [175, 318], [176, 341], [275, 286], [361, 209], [362, 130], [406, 221], [442, 159], [531, 97], [524, 151], [497, 174], [544, 227], [526, 246], [300, 170], [470, 75], [250, 175], [585, 180], [455, 245]];
const save = new SaveStore('orchard');
interface Saved { coins: number; trucks: number; fruit: number }

type Stage = 'growing' | 'ripe' | 'claimed' | 'falling';
interface Fruit { kind: number; mesh: THREE.Mesh<THREE.BufferGeometry, ReturnType<typeof toon>>; flower: THREE.Mesh; spot: THREE.Vector3; stage: Stage; /** Growth from 0 to 1, then seconds left before it falls. */ t: number; vy: number }
/** Arm positions are measured from the robot, which moves. */
interface Job { arm: Arm; fruit: Fruit | null; phase: 'idle' | 'reach' | 'carry' | 'home'; t: number; from: THREE.Vector3; to: THREE.Vector3 }
interface Crate { kind: number; mesh: THREE.Mesh }

function fruitShape(k: Kind) {
  if (k.shape === 'long') return new THREE.SphereGeometry(k.size, 16, 12).scale(0.86, 1.22, 0.86);
  if (k.shape === 'round') return new THREE.SphereGeometry(k.size, 16, 12);
  const a = new THREE.SphereGeometry(k.size, 14, 10).translate(-k.size * 0.85, -k.size * 0.2, 0).toNonIndexed(), b = new THREE.SphereGeometry(k.size, 14, 10).translate(k.size * 0.85, k.size * 0.25, 0).toNonIndexed(), g = new THREE.BufferGeometry();
  for (const n of ['position', 'normal', 'uv']) g.setAttribute(n, new THREE.Float32BufferAttribute([...a.getAttribute(n).array, ...b.getAttribute(n).array], a.getAttribute(n).itemSize)); return g;
}
function flowerShape() { const s = new THREE.Shape(); for (let i = 0; i <= 50; i++) { const a = (i / 50) * Math.PI * 2, r = 0.055 + 0.045 * Math.abs(Math.sin(a * 2.5)); if (i) s.lineTo(Math.cos(a) * r, Math.sin(a) * r); else s.moveTo(Math.cos(a) * r, Math.sin(a) * r); } return new THREE.ShapeGeometry(s); }

class Orchard extends Scene {
  override camera = new THREE.PerspectiveCamera(FOV, 16 / 9, 0.1, 200);
  coins = 0; trucks = 0; shipped = 0; lost = 0; fruits: Fruit[] = []; jobs: Job[] = []; crates: Crate[] = [];
  /** Seconds until the truck stops beside the wagon. */
  eta = TRUCK_EVERY; phase: 'away' | 'coming' | 'loading' | 'leaving' = 'away';
  /** The robot, wagon and crew drive as one. */
  rig = new THREE.Group(); speed = 0; dest: number | null = null;
  private lorry!: THREE.Group; private aboard: Crate[] = []; private flying = 0; private clock = 0; private loadCoins = 0; private loadCount = 0; private truckFrom = 0;
  private cast: AnimeCharacter[] = []; private robot!: ReturnType<typeof harvester>; private hose!: Arm; private trees: THREE.Group[] = []; private hedges: THREE.Group[] = []; private hedgeWidth = 27; private field!: ReturnType<typeof meadow>; private follow: THREE.Object3D[] = []; private sky!: THREE.Object3D; private front!: THREE.Object3D; private lights!: ReturnType<typeof animeLights>; private wheels: THREE.Object3D[] = []; private lorryWheels: THREE.Object3D[] = [];
  private shapes = KINDS.map(fruitShape); private skins = KINDS.map((k) => toon({ color: k.ripe, rim: 0.45, rimColor: '#ffe0a0' })); private pool: THREE.Mesh[][] = KINDS.map(() => []);
  private ring!: THREE.Mesh; private hover: Fruit | null = null; private look = { x: 0, y: 0 }; private camX = 0; private lean = 0; private abort = new AbortController();
  private hud!: HTMLElement; private purse!: HTMLElement; private cargo!: HTMLElement; private bar!: Bar; private due!: HTMLElement; private note!: HTMLElement; private noteFor = 0; private chips: { el: HTMLElement; count: HTMLElement }[] = [];

  override start() {
    const root = this.root; root.background = new THREE.Color('#0b62bd'); this.sky = backdrop(); root.add(this.sky);
    this.lights = animeLights(root, { sun: '#fff0c4', sky: '#cfe4ff', ground: '#8a9a5a', intensity: 2.5, fill: 1.75, direction: [SUN.x * 10, SUN.y * 10, SUN.z * 10], area: 8 });
    const plane = (w: number, d: number, color: string, y: number, z: number) => { const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d).rotateX(-Math.PI / 2), toon({ color, rim: 0 })); m.position.set(0, y, z); m.receiveShadow = true; root.add(m); this.follow.push(m); };
    plane(70, 40, '#b9b440', 0, 0); plane(70, 1.9, '#c79a5e', 0.01, ROAD); plane(70, 0.26, '#a87a48', 0.02, ROAD - 0.5); plane(70, 0.26, '#a87a48', 0.02, ROAD + 0.55);
    // One stretch of distant trees, repeated as you drive. Farther trees fade towards the colour of the sky.
    const hedge = new THREE.Group();
    hedge.add(canopy([[560, 330, 40], [600, 300, 44], [575, 385, 55], [640, 400, 48], [690, 395, 40], [-240, 350, 60], [-180, 390, 60]], -7, { per: 800, leaf: 0.25, seed: 5, core: '#4f9a72', tones: ['#3f8a68', '#62ab74', '#92c878', '#cbe58e'] }));
    hedge.add(canopy([[700, 425, 48], [770, 385, 52], [840, 395, 58], [905, 400, 52], [975, 385, 66], [1060, 380, 80], [1150, 390, 80], [620, 430, 40], [850, 440, 50], [950, 445, 55], [-60, 340, 90], [30, 385, 70], [-160, 350, 100]], -5.2, { per: 650, leaf: 0.26, seed: 6, core: '#23683f', tones: ['#1f6340', '#3a8548', '#62a94c', '#a9d25e'] }));
    this.hedges = [hedge, hedge.clone()]; root.add(...this.hedges);

    KINDS.forEach((k, i) => {
      const t = tree(k, i), board = sign(k.name, k.ripe); board.position.copy(at(92, 0, -0.75)).setY(0); board.rotation.y = 0.12; t.add(board); t.position.x = i * GAP; root.add(t); this.trees.push(t);
      const petals = new THREE.MeshBasicMaterial({ color: k.petal, side: THREE.DoubleSide }), petal = flowerShape();
      for (const [x, y] of SPOTS) {
        const spot = at(...onTree(k, x + (i ? rand.range(-14, 14) : 0), y + (i ? rand.range(-12, 12) : 0)), -0.25); spot.x += i * GAP;
        const mesh = new THREE.Mesh(this.shapes[i], toon({ color: k.unripe, rim: 0.45, rimColor: '#ffe0a0' })), flower = new THREE.Mesh(petal, petals); mesh.castShadow = true; addOutlines(mesh, 0.007, '#4a1f1a'); mesh.position.copy(spot); flower.position.copy(spot); flower.position.z += 0.06; root.add(mesh, flower);
        this.fruits.push({ kind: i, mesh, flower, spot, stage: 'growing', t: rand.range(0, 0.72), vy: 0 });
      }
    });

    this.robot = harvester(); this.cast = people(); this.rig.add(this.robot.group, wagon(), ...this.cast.map((c) => c.object)); this.lorry = truck(); this.lorry.visible = false; this.lorry.position.z = ROAD;
    this.field = meadow(); this.front = framing(); root.add(this.rig, this.lorry, this.field.group, this.front);
    this.rig.traverse((o) => { if (o.userData.wheel) this.wheels.push(o); }); this.lorry.traverse((o) => { if (o.userData.wheel) this.lorryWheels.push(o); });
    const R = this.robot.group, arm = (x: number, y: number, side: number, hx: number, hy: number, wave: number, back = false) => this.jobs.push({ arm: new Arm(R, at(x, y, back ? -0.3 : 0.45), side, at(hx, hy, back ? -0.1 : 0.35), wave, true, back ? -0.55 : 0.9), fruit: null, phase: 'idle', t: 0, from: new V(), to: new V() });
    arm(345, 300, -1, 246, 138, -0.95); arm(415, 278, 0.2, 428, 165, 1.5); arm(448, 300, 1, 607, 372, 1, true); this.hose = new Arm(R, at(362, 305, 0.55), 0, at(352, 412, 0.6), 0.35, false);
    this.ring = new THREE.Mesh(new THREE.TorusGeometry(0.19, 0.014, 6, 32), new THREE.MeshBasicMaterial({ color: '#fff7cf' })); this.ring.visible = false; root.add(this.ring);

    const old = save.get<Saved>('run'); if (old) { this.coins = old.coins; this.trucks = old.trucks; this.shipped = old.fruit; }
    this.buildHud();
    const opt = { signal: this.abort.signal }; this.game.el.addEventListener('pointerdown', (e) => { this.aim(e); if (this.hover) this.pick(this.hover); }, opt); this.game.el.addEventListener('pointermove', (e) => this.aim(e), opt); window.addEventListener('keydown', (e) => { if (e.code === 'KeyH') this.hud.style.opacity = this.hud.style.opacity === '0' ? '1' : '0'; }, opt);
    this.fx.emit(5, () => { const p = at(rand.range(0, 1000), rand.range(120, 480), rand.range(0.5, 4)); this.fx.burst(p.x + this.camX, p.y, p.z, { count: 1, color: '#fff2b0', size: 0.035, speed: 0.15, life: 5, drag: 0.1 }); });
    this.game.audio.music(tune);
  }
  override stop() { this.abort.abort(); }
  private buildHud() {
    const panel = 'background:#1b2a1fd9;border-radius:10px;color:#fff;', el = (parent: HTMLElement, css: string, text = '') => { const e = h('div', '', text, parent); e.style.cssText = css; return e; };
    this.hud = el(this.ui, 'position:absolute;inset:0;transition:opacity .3s');
    const box = el(this.hud, `${panel}position:absolute;right:20px;top:18px;width:190px;padding:10px 14px;font:700 13px/1.5 var(--font);font-variant-numeric:tabular-nums`); this.purse = el(box, 'font-size:19px;line-height:1.3'); this.due = el(box, 'color:#ffe19a'); this.cargo = el(box, ''); this.bar = new Bar(box, '#f0833a', '100%'); this.bar.el.style.cssText += ';transform:none;border-radius:6px;margin-top:4px';
    const foot = el(this.hud, 'position:absolute;left:12px;right:12px;bottom:16px;display:flex;flex-direction:column;align-items:center;gap:8px'); this.note = el(foot, `${panel}padding:8px 14px;font:600 14px/1.4 var(--font);text-align:center;transition:opacity .4s`);
    const row = el(foot, 'display:flex;flex-wrap:wrap;justify-content:center;gap:6px');
    KINDS.forEach((k, i) => {
      const b = h('button', '', '', row); b.setAttribute('type', 'button'); b.setAttribute('aria-label', `Drive to the ${k.name.toLowerCase()} tree`); b.style.cssText = `${panel}display:flex;align-items:center;gap:7px;min-height:40px;padding:0 13px;border:2px solid transparent;font:700 13px var(--font);cursor:pointer;pointer-events:auto`;
      el(b, `width:13px;height:13px;border-radius:50%;background:${k.ripe}`); el(b, '', k.name); const count = el(b, 'min-width:16px;text-align:right;color:#ffe19a;font-variant-numeric:tabular-nums', '0');
      b.addEventListener('pointerdown', (e) => { e.stopPropagation(); e.preventDefault(); }); b.addEventListener('click', () => { b.blur(); this.dest = i * GAP; }); this.chips.push({ el: b, count });
    });
    this.say('Wait for fruit to ripen, then click it. Drive with A and D, or choose a tree.', 12);
  }
  private say(text: string, seconds = 4) { this.note.textContent = text; this.note.style.opacity = '1'; this.noteFor = seconds; }

  // ---- Choosing and picking fruit
  private inReach(f: Fruit) { const x = f.spot.x - this.rig.position.x; return x > REACH[0] && x < REACH[1]; }
  private aim(e: PointerEvent) {
    const r = this.game.el.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top, v = new V(); this.look = { x: (x / r.width) * 2 - 1, y: 1 - (y / r.height) * 2 }; let best = e.pointerType === 'touch' ? 48 : 34; this.hover = null;
    for (const f of this.fruits) { if ((f.stage !== 'ripe' && f.stage !== 'growing') || Math.abs(f.spot.x - this.camX) > 9) continue; v.copy(f.mesh.position).project(this.camera); const d = Math.hypot((v.x * 0.5 + 0.5) * r.width - x, (0.5 - v.y * 0.5) * r.height - y) + (f.stage === 'ripe' ? 0 : 8); if (d < best) { best = d; this.hover = f; } }
  }
  /** Up and down step through the ripe fruit in reach, left to right. */
  private step(d: number) { const list = this.fruits.filter((f) => f.stage === 'ripe' && this.inReach(f)).sort((a, b) => a.spot.x - b.spot.x); if (list.length) this.hover = list[(this.hover && list.includes(this.hover) ? list.indexOf(this.hover) + d + list.length : 0) % list.length]; }
  pick(f: Fruit | null) {
    if (!f) return;
    const refuse = (why: string) => { this.fx.text(f.mesh.position, why, { size: 18, color: '#fff3c0' }); this.game.audio.play('blip', 0.8); };
    if (f.stage === 'growing') return refuse(`Ripe in ${Math.ceil((1 - f.t) * KINDS[f.kind].grow)} s`);
    if (f.stage !== 'ripe') return;
    if (!this.inReach(f)) return refuse('Drive closer');
    if (this.crates.length + this.jobs.filter((j) => j.fruit).length >= WAGON) return refuse('Wagon is full');
    const free = this.jobs.filter((j) => j.phase === 'idle' || j.phase === 'home'); if (!free.length) return refuse('All arms are busy');
    const local = f.spot.clone(); local.x -= this.rig.position.x; const j = free.sort((a, b) => a.arm.tip.distanceTo(local) - b.arm.tip.distanceTo(local))[0];
    f.stage = 'claimed'; j.fruit = f; this.send(j, 'reach', local.add(new V(0, -0.13, 0.12))); this.game.audio.play('select'); this.hover = null;
  }
  private send(j: Job, phase: Job['phase'], to: THREE.Vector3) { j.phase = phase; j.t = 0; j.from.copy(j.arm.tip); j.to.copy(to); }
  private regrow(f: Fruit) { f.stage = 'growing'; f.t = 0; f.mesh.position.copy(f.spot); f.mesh.rotation.z = 0; }
  private stash(kind: number, from: THREE.Vector3) {
    let mesh = this.pool[kind].pop(); if (!mesh) { mesh = new THREE.Mesh(this.shapes[kind], this.skins[kind]); mesh.castShadow = true; addOutlines(mesh, 0.007, '#4a1f1a'); }
    const n = this.crates.length, layer = Math.floor(n / 36), m = mesh, to = new V(PILE.x0 + (((n % 12) + (layer % 2) * 0.5) / 12) * (PILE.x1 - PILE.x0) + rand.range(-0.03, 0.03), PILE.y - 0.02 + layer * 0.13 + rand.range(-0.02, 0.03), 0.4 - (Math.floor(n / 12) % 3) * 0.3);
    this.rig.add(m); this.crates.push({ kind, mesh: m }); m.rotation.z = rand.range(-1, 1);
    const a = from.clone(); m.position.copy(a); this.tweens.run(0.4, (k) => { if (m.parent === this.rig) m.position.set(a.x + (to.x - a.x) * k, a.y + (to.y - a.y) * k * k, a.z + (to.z - a.z) * k); }, () => { this.game.audio.play('coin', 0.7); this.fx.burst(to.x + this.rig.position.x, to.y + 0.1, to.z + 0.2, { count: 6, shape: 'star', color: ['#fff2a8', KINDS[kind].ripe], size: 0.13, speed: 1.5, life: 0.4 }); });
  }

  override update(dt: number) {
    const { input } = this.game; if (input.pressed('up')) this.step(1); if (input.pressed('down')) this.step(-1);
    if (input.pressed('confirm')) { if (!this.hover || !this.inReach(this.hover)) { this.hover = null; this.step(1); } if (this.hover) this.pick(this.hover); else this.say('Nothing ripe in reach yet.', 2); }
    this.drive(dt); this.runTruck(dt); this.runArms(dt); this.growFruit(dt);
    if (this.noteFor > 0 && (this.noteFor -= dt) <= 0) this.note.style.opacity = '0'; this.refreshHud();
  }
  private drive(dt: number) {
    const { input } = this.game, key = (input.held('right') ? 1 : 0) - (input.held('left') ? 1 : 0), x = this.rig.position.x; if (key) this.dest = null;
    let want = key * SPEED; if (this.dest !== null) { const d = this.dest - x; want = clamp(d * 2.2, -SPEED, SPEED); if (Math.abs(d) < 0.02 && Math.abs(this.speed) < 0.05) this.dest = null; }
    if (this.phase === 'loading') { if (key) this.say('Hold still, the truck is loading.', 1.5); want = 0; }
    this.speed = damp(this.speed, want, this.phase === 'loading' ? 14 : 5, dt); if (Math.abs(this.speed) < 0.005) this.speed = 0;
    this.rig.position.x = clamp(x + this.speed * dt, 0, END); const moved = this.rig.position.x - x; if (!moved) this.speed = 0;
    for (const w of this.wheels) w.rotation.z -= moved / w.userData.wheel;
    if (Math.abs(this.speed) > 1 && rand.chance(dt * 12)) this.fx.burst(this.rig.position.x + rand.range(-2.8, 3), 0.12, 0.7, { count: 1, color: ['#d8c48a', '#b9a860'], size: 0.16, speed: 0.6, life: 0.8, gravity: -0.4, glow: false });
  }
  private runArms(dt: number) {
    for (const j of this.jobs) {
      if (j.phase === 'idle') continue;
      const f = j.fruit;
      if (j.phase === 'reach' && f) { j.to.set(f.spot.x - this.rig.position.x, f.spot.y - 0.13, f.spot.z + 0.12); if (!this.inReach(f)) { f.stage = 'ripe'; f.t = Math.max(f.t, 5); j.fruit = null; this.send(j, 'home', j.arm.home); continue; } }
      j.t += dt / clamp(j.from.distanceTo(j.to) * 0.3, 0.35, 1.1); const k = ease.inOut(Math.min(1, j.t)), up = Math.sin(k * Math.PI); j.arm.tip.lerpVectors(j.from, j.to, k); j.arm.tip.z += up * 0.45; if (j.phase === 'carry') j.arm.tip.y += up * 0.35;
      if (j.phase === 'carry' && f) f.mesh.position.set(j.arm.tip.x + this.rig.position.x, j.arm.tip.y + 0.1, j.arm.tip.z + 0.03);
      if (j.t < 1) continue;
      if (j.phase === 'reach') { this.game.audio.play('jump', 0.6); this.fx.burst(f!.spot.x, f!.spot.y, 0.2, { count: 5, shape: 'petal', color: KINDS[f!.kind].tones.slice(3, 5), size: 0.08, speed: 1.2, life: 1, gravity: 1.5, glow: false }); this.send(j, 'carry', at(rand.range(615, 690), 378, 0.3)); }
      else if (j.phase === 'carry') { this.stash(f!.kind, j.arm.tip.clone().add(new V(0, 0.1, 0.03))); this.regrow(f!); j.fruit = null; this.send(j, 'home', j.arm.home); if (this.crates.length === WAGON) this.say('The wagon is full. Wait for the truck.', 5); }
      else j.phase = 'idle';
    }
  }
  private growFruit(dt: number) {
    for (const f of this.fruits) {
      const k = KINDS[f.kind], m = f.mesh;
      if (f.stage === 'growing') { f.t += dt / k.grow; if (f.t >= 1) { f.stage = 'ripe'; f.t = rand.range(60, 120); if (Math.abs(f.spot.x - this.camX) < 7) this.fx.burst(f.spot.x, f.spot.y, 0.1, { count: 4, shape: 'star', color: ['#fff6c0'], size: 0.12, speed: 0.9, life: 0.5 }); } }
      else if (f.stage === 'ripe') { if ((f.t -= dt) <= 0) { f.stage = 'falling'; f.vy = 0; } }
      else if (f.stage === 'falling') { f.vy -= 9 * dt; m.position.y += f.vy * dt; if (m.position.y < 0.1) { this.lost++; this.regrow(f); } }
      // Blossom first, then a small green fruit that swells, then colour in the last third.
      const g = f.stage === 'growing' ? f.t : 1, flower = g < 0.22; f.flower.visible = flower && Math.abs(f.spot.x - this.camX) < 11; m.visible = !flower && Math.abs(m.position.x - this.camX) < 11; f.flower.scale.setScalar(0.5 + Math.min(1, g / 0.12) * 0.8);
      m.scale.setScalar(0.3 + clamp((g - 0.22) / 0.6, 0, 1) * 0.7); m.material.color.set(k.unripe).lerp(ripeColors[f.kind], clamp((g - 0.6) / 0.4, 0, 1) ** 1.5);
      if (f.stage === 'ripe') { const loose = f.t < 6; m.rotation.z = loose ? Math.sin(f.t * 24) * 0.2 : 0; m.position.x = f.spot.x + (loose ? Math.sin(f.t * 30) * 0.02 : 0); }
    }
  }

  // ---- The truck: drives up the back road, takes the whole wagon load, and leaves
  private runTruck(dt: number) {
    const L = this.lorry, park = this.rig.position.x + at(690, 0, ROAD).x, before = L.position.x;
    if (this.phase !== 'loading') this.eta = Math.max(0, this.eta - dt);
    if (this.phase === 'away' && this.eta <= DRIVE_UP) { this.phase = 'coming'; L.visible = true; this.truckFrom = this.rig.position.x - 13; L.position.x = this.truckFrom; this.game.audio.play('chime', 0.7); this.say('The truck is coming!', 5); }
    else if (this.phase === 'coming') { const k = 1 - this.eta / DRIVE_UP; L.position.x = this.truckFrom + (park - this.truckFrom) * ease.inOut(k); if (this.eta <= 0) { this.phase = 'loading'; this.dest = null; this.clock = 0; this.loadCoins = this.loadCount = 0; this.eta = TRUCK_EVERY; if (!this.crates.length) this.say('The wagon is empty. Nothing to collect this time.', 5); } }
    else if (this.phase === 'loading') {
      this.clock += dt; if (this.crates.length) { while (this.clock > 0.07 && this.crates.length) { this.clock -= 0.07; this.hoist(this.crates.pop()!); } }
      else if (!this.flying && this.clock > 1.2) { this.phase = 'leaving'; this.clock = 0; if (this.loadCount) this.sell(); }
      if (this.flying) this.clock = Math.min(this.clock, 0.07);
    } else if (this.phase === 'leaving') { this.clock += dt; L.position.x += Math.min(7, this.clock * 3.2) * dt; if (L.position.x > this.camX + 16) { this.phase = 'away'; L.visible = false; for (const c of this.aboard) { c.mesh.removeFromParent(); this.pool[c.kind].push(c.mesh); } this.aboard = []; } }
    const moved = L.position.x - before; if (L.visible && Math.abs(moved) < 2) { for (const w of this.lorryWheels) w.rotation.z -= moved / w.userData.wheel; if (moved > 0.02 && rand.chance(dt * 14)) this.fx.burst(L.position.x - 1.6, 0.2, ROAD + 0.4, { count: 2, color: ['#e3cc9a', '#c9ad78'], size: 0.3, speed: 0.7, life: 1, gravity: -0.5, glow: false }); }
  }
  private hoist(c: Crate) {
    const n = this.aboard.length, m = c.mesh, layer = Math.floor(n / 48), from = m.getWorldPosition(new V()).sub(this.lorry.position), to = new V(-1.25 + ((n % 12) + (layer % 2) * 0.5) * 0.22 + rand.range(-0.03, 0.03), 1.66 + layer * 0.15 + rand.range(-0.02, 0.03), 0.48 - (Math.floor(n / 12) % 4) * 0.3);
    this.aboard.push(c); this.lorry.add(m); m.position.copy(from); this.flying++;
    this.tweens.run(0.6, (k) => { m.position.lerpVectors(from, to, k); m.position.y += Math.sin(k * Math.PI) * 1.1; }, () => { this.flying--; this.loadCount++; this.loadCoins += KINDS[c.kind].value; this.coins += KINDS[c.kind].value; this.game.audio.play('coin', 0.5); });
  }
  private sell() {
    this.trucks++; this.shipped += this.loadCount; save.set('run', { coins: this.coins, trucks: this.trucks, fruit: this.shipped } satisfies Saved); this.game.audio.play('chime');
    this.say(`Truck ${this.trucks} took ${this.loadCount} fruit for ${this.loadCoins} coins.`, 7); this.fx.burst(this.lorry.position.x, 2.3, ROAD + 1, { count: 45, shape: 'star', color: ['#ffe48a', '#ffb35c', '#ffffff'], size: 0.2, speed: 3.5, life: 1.2 });
    for (const c of this.cast) c.setExpression('happy'); this.tweens.after(6, () => { for (const c of this.cast) c.setExpression('smile'); });
  }
  private refreshHud() {
    const set = (e: HTMLElement, t: string) => { if (e.textContent !== t) e.textContent = t; }, s = Math.ceil(this.eta);
    set(this.purse, `${this.coins} coins`); set(this.cargo, `Wagon ${this.crates.length} / ${WAGON}`); this.bar.set(this.crates.length / WAGON); set(this.due, this.phase === 'loading' ? 'Truck is loading' : `Truck in ${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`);
    const ripe = KINDS.map(() => 0); for (const f of this.fruits) if (f.stage === 'ripe') ripe[f.kind]++;
    const near = Math.round(this.rig.position.x / GAP); this.chips.forEach((c, i) => { set(c.count, String(ripe[i])); const b = i === near ? '#ffe19a' : 'transparent'; if (c.el.dataset.b !== b) { c.el.dataset.b = b; c.el.style.borderColor = b; } });
  }
  override render(dt: number) {
    wind.value += dt; for (const c of this.cast) c.update(dt); for (const j of this.jobs) if (dt) j.arm.update(dt); if (dt) this.hose.update(dt);
    this.robot.head.rotation.y = Math.sin(this.time * 0.35) * 0.25; (this.robot.holo.material as THREE.MeshBasicMaterial).opacity = 0.84 + Math.sin(this.time * 7) * 0.04;
    this.rig.position.y = this.speed ? Math.abs(Math.sin(this.rig.position.x * 3.1)) * 0.018 : 0;
    if (this.hover && this.hover.stage !== 'ripe' && this.hover.stage !== 'growing') this.hover = null;
    this.ring.visible = !!this.hover; if (this.hover) { this.ring.position.copy(this.hover.spot); this.ring.position.z += 0.2; this.ring.scale.setScalar(1 + Math.sin(this.time * 6) * 0.06); }
    // The camera rides with the robot and leans slightly with the mouse. Narrow windows widen the view to keep everything in frame.
    const c = this.camera, lean = matchMedia('(prefers-reduced-motion: reduce)').matches ? 0 : 1; this.camX = damp(this.camX, this.rig.position.x, 6, dt);
    const off = this.lean = damp(this.lean, this.look.x * 0.32 * lean, 3, dt); c.position.set(this.camX + off, damp(c.position.y || EYE, EYE + this.look.y * 0.1 * lean, 3, dt), DIST); c.lookAt(this.camX + off * 0.25, EYE, 0);
    const fov = c.aspect < 1.6 ? (Math.atan((Math.tan((FOV * Math.PI) / 360) * 1.6) / c.aspect) * 360) / Math.PI : FOV; if (Math.abs(fov - c.fov) > 0.01) { c.fov = fov; c.updateProjectionMatrix(); }
    // Scenery: the sky drifts slowly, nearby branches trail behind, and hedges and flowers repeat.
    const x = this.camX, near = (px: number, span: number) => Math.round((x - px) / span) * span; for (const o of this.follow) o.position.x = x; this.sky.position.x = this.skyX + x * 0.93; this.front.position.x = x - this.speed * 0.1; this.lights.follow(new V(x, 0, 0));
    this.trees.forEach((t) => { t.visible = Math.abs(t.position.x - x) < 13; }); const base = Math.floor(x / this.hedgeWidth); this.hedges.forEach((g, i) => { g.position.x = (base + ((i - base) % 2 + 2) % 2) * this.hedgeWidth; });
    for (const b of this.field.blooms) b.position.x = near(b.children[0].position.x, 13);
  }
  private skyX = at(500, 0).x;
}
const ripeColors = KINDS.map((k) => new THREE.Color(k.ripe));
void new Game({ name: 'orchard', mode: '3d', post: { bloom: 0.07, bloomThreshold: 0.97, saturation: 1.12, contrast: 1.05, vignette: 0.16 } }).run(new Orchard());
