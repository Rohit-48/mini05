import type { Game } from '../core/game';
import type { Scene } from '../core/scene';
import type { Track } from '../core/audio';
import { ButtonList, h } from '../core/ui';
import { clamp, rand } from '../core/math';
import type { Expression } from '../character/face';
import { StoryRunner, parseScript, type Snapshot, type Vars } from './script';
import { drawPortrait, type PortraitSpec } from './portrait';
import { drawBackdrop } from './backdrop';

export interface Actor { name: string; color?: string; look?: PortraitSpec; /** Use a picture instead: return its URL for a mood. */ image?: (mood: string) => string }
export interface NovelOptions {
  script: string; cast: Record<string, Actor>; music?: Record<string, Track | string>; vars?: Vars;
  /** Draw or load your own backdrop. Return nothing to use a built-in one. */
  backdrop?: (name: string) => HTMLElement | undefined;
  onEvent?: (name: string, args: string[]) => void;
  onEnd?: (vars: Vars) => void;
  /** Hide the stage and only show the dialogue box, for talking over a 3D scene. */
  overlay?: boolean; tools?: boolean;
}
const SPOT: Record<string, number> = { farleft: 14, left: 28, center: 50, right: 72, farright: 86 };

/** Shows a story: backdrops, characters, typewriter text, choices, auto, skip, history and saves. Call `update()` each step. */
export class NovelView {
  readonly runner: StoryRunner;
  private game: Game; private root: HTMLElement; private stage: HTMLElement; private box: HTMLElement; private nameEl: HTMLElement; private textEl: HTMLElement; private more: HTMLElement;
  private actors = new Map<string, { el: HTMLElement; key: string; at: string }>();
  private full = ''; private shown = 0; private speaker: string | null = null; private waiting = 0; private hold = 0; private done = false; private started = false;
  private choices: { el: HTMLElement; list: ButtonList } | null = null;
  private log: { who: string; text: string }[] = []; private logEl: HTMLElement | null = null;
  private bg = ''; private song = ''; private weather: Weather | null = null; private cache = new Map<string, HTMLCanvasElement>(); private mouth = 0;
  private autoBtn?: HTMLElement; private skipBtn?: HTMLElement;
  /** Letters per second. */
  speed = 46;
  auto = false; skip = false;

  constructor(scene: Scene, private o: NovelOptions) {
    this.game = scene.game;
    this.runner = new StoryRunner(parseScript(o.script), o.vars);
    this.runner.onEffect = (e) => {
      if (e.type === 'sfx') { this.game.audio.play(e.name); return; }
      if (e.name === 'shake') { this.root.classList.remove('kz-shake'); void this.root.offsetWidth; this.root.classList.add('kz-shake'); }
      if (e.name === 'flash') { const f = h('div', '', '', this.root); f.style.cssText = `position:absolute;inset:0;background:${e.args[0] ?? '#fff'};transition:opacity .5s`; requestAnimationFrame(() => { f.style.opacity = '0'; }); setTimeout(() => f.remove(), 600); }
      o.onEvent?.(e.name, e.args);
    };
    this.root = h('div', 'live', '', scene.ui); this.root.style.cssText = 'position:absolute;inset:0;z-index:7';
    this.stage = h('div', 'kz-stage', '', this.root); this.stage.hidden = !!o.overlay;
    this.box = h('div', 'kz-dialog', '', this.root); this.nameEl = h('div', 'name', '', this.box); this.textEl = h('div', 'text', '', this.box); this.more = h('div', 'next', '▼', this.box);
    this.root.addEventListener('click', () => this.advance());
    if (o.tools ?? !o.overlay) this.buildTools();
  }
  start() { this.started = true; this.step(); }

  private buildTools() {
    const bar = h('div', 'kz-tools', '', this.root);
    const btn = (label: string, fn: () => void) => { const b = h('button', '', label, bar); b.tabIndex = -1; b.addEventListener('click', (e) => { e.stopPropagation(); fn(); }); return b; };
    this.autoBtn = btn('Auto', () => { this.auto = !this.auto; this.skip = false; });
    this.skipBtn = btn('Skip', () => { this.skip = !this.skip; this.auto = false; });
    btn('History', () => this.toggleLog());
    btn('Save', () => this.toast(this.game.save.set('quick', { snap: this.runner.snapshot(), log: this.log.slice(-60) }) ? 'Saved' : 'Could not save: browser storage is blocked'));
    btn('Load', () => this.toast(this.load() ? 'Loaded' : 'No save yet'));
  }
  private toast(t: string) { const e = h('div', 'kz-toast', t, this.root); setTimeout(() => e.remove(), 1800); }
  /** Continue from the quick save. Returns false if there is none that fits. */
  load(slot = 'quick'): boolean {
    const s = this.game.save.get<{ snap: Snapshot; log: { who: string; text: string }[] }>(slot);
    if (!s) return false;
    try { this.runner.restore(s.snap); } catch { return false; }
    this.closeChoices(); this.logEl?.remove(); this.logEl = null; this.log = s.log.slice(0, -1); this.done = false; this.started = true; this.waiting = 0; this.skip = this.auto = false; this.step(); return true;
  }
  private toggleLog() {
    if (this.logEl) { this.logEl.remove(); this.logEl = null; return; }
    this.auto = this.skip = false;
    this.logEl = h('div', 'kz-log', '', this.root);
    for (const l of this.log) { const p = h('p', '', '', this.logEl); if (l.who) h('b', '', l.who, p); p.append(l.text); }
    this.logEl.addEventListener('click', (e) => { e.stopPropagation(); if (!getSelection()?.toString()) this.toggleLog(); });
    this.logEl.scrollTop = this.logEl.scrollHeight;
  }

  /** Finish the current line, or move on if it is already complete. */
  advance() {
    if (this.done || !this.started || this.choices || this.logEl || this.waiting > 0) return;
    if (this.shown < this.full.length) { this.shown = this.full.length; this.textEl.textContent = this.full; return; }
    this.step();
  }
  private step() {
    const s = this.runner.next();
    this.sync(s.type === 'say' ? s.who : null);
    this.hold = 0;
    this.box.style.visibility = s.type === 'wait' || s.type === 'end' ? 'hidden' : '';
    if (s.type === 'say') {
      const a = s.who ? this.o.cast[s.who] : null;
      this.speaker = s.who; this.full = s.text; this.shown = 0; this.textEl.textContent = '';
      this.nameEl.textContent = a?.name ?? s.who ?? ''; this.box.style.setProperty('--name', a?.color ?? 'var(--accent)');
      this.log.push({ who: a?.name ?? s.who ?? '', text: s.text });
    } else if (s.type === 'choice') {
      this.skip = this.auto = false;
      const el = h('div', 'kz-choices', '', this.root); el.addEventListener('click', (e) => e.stopPropagation());
      this.choices = { el, list: new ButtonList(this.game, el, s.options.map((x) => x.text), (i) => { this.log.push({ who: '', text: `▶ ${s.options[i].text}` }); this.closeChoices(); this.runner.jump(s.options[i].to); this.step(); }) };
    } else if (s.type === 'wait') this.waiting = this.skip ? 0.05 : s.seconds;
    else { this.done = true; this.speaker = null; this.o.onEnd?.(this.runner.vars); }
  }
  private closeChoices() { this.choices?.el.remove(); this.choices = null; }

  /** Make the screen match the story's state. */
  private sync(who: string | null) {
    const s = this.runner.stage;
    if (s.music !== this.song) { this.song = s.music; this.game.audio.music(s.music === 'none' || !s.music ? null : this.o.music?.[s.music] ?? s.music); }
    if (this.o.overlay) return;
    if (s.bg !== this.bg) {
      this.bg = s.bg; const old = this.stage.querySelectorAll('.bg'), el = this.o.backdrop?.(s.bg) ?? drawBackdrop(s.bg);
      el.classList.add('bg'); if (old.length) old[old.length - 1].after(el); else this.stage.prepend(el); setTimeout(() => old.forEach((x) => x.remove()), 800);
    }
    if (s.weather !== (this.weather?.kind ?? 'none')) { this.weather?.el.remove(); this.weather = s.weather === 'none' ? null : new Weather(s.weather, this.stage); }
    for (const [id, a] of this.actors) if (!s.actors[id]) { a.el.style.opacity = '0'; setTimeout(() => a.el.remove(), 350); this.actors.delete(id); }
    for (const [id, st] of Object.entries(s.actors)) {
      let a = this.actors.get(id);
      if (!a) { a = { el: h('div', 'actor'), key: '', at: '' }; this.stage.insertBefore(a.el, this.weather?.el ?? null); this.actors.set(id, a); }
      if (a.at !== st.at) { a.at = st.at; a.el.style.left = `${SPOT[st.at]}%`; }
      this.dress(id, st.mood, false);
      a.el.classList.toggle('dim', !!who && who !== id && who in s.actors); a.el.classList.toggle('talk', who === id);
    }
  }
  private dress(id: string, mood: string, talk: boolean) {
    const a = this.actors.get(id), who = this.o.cast[id];
    if (!who) throw new Error(`"${id}" is on stage but not in the cast.`);
    if (!a || a.key === mood + talk) return;
    a.key = mood + talk;
    if (who.image) { let img = a.el.querySelector('img'); if (!img) { img = h('img', '', '', a.el); img.style.height = '100%'; img.alt = who.name; } img.src = who.image(mood); return; }
    const key = `${id}/${a.key}`; let cv = this.cache.get(key);
    if (!cv) { cv = drawPortrait(who.look ?? {}, mood as Expression, talk); this.cache.set(key, cv); }
    a.el.replaceChildren(cv);
  }

  update(dt: number) {
    this.weather?.draw(dt);
    this.autoBtn?.classList.toggle('on', this.auto); this.skipBtn?.classList.toggle('on', this.skip);
    if (this.done || !this.started || this.logEl) return;
    if (this.choices) { this.choices.list.update(); return; }
    if (this.waiting > 0) { if ((this.waiting -= dt) <= 0) this.step(); return; }
    const before = Math.floor(this.shown);
    if (before < this.full.length) {
      // Pause on punctuation so lines read naturally.
      this.shown = clamp(this.shown + dt * this.speed * (/[.,!?…—。、]/.test(this.full[before - 1] ?? '') ? 0.22 : 1), 0, this.full.length);
      const now = Math.floor(this.shown);
      if (now !== before) { this.textEl.textContent = this.full.slice(0, now); if (now % 3 === 0 && !this.skip) this.game.audio.play('blip'); }
    }
    const typing = this.shown < this.full.length; this.more.style.visibility = typing ? 'hidden' : '';
    const st = this.speaker ? this.runner.stage.actors[this.speaker] : undefined;
    if (st && !this.o.overlay && !this.o.cast[this.speaker!].image) { this.mouth += dt; this.dress(this.speaker!, st.mood, typing && this.mouth % 0.24 < 0.12); }
    if (this.game.input.pressed('confirm') || this.game.input.pressed('attack') && this.o.overlay) { this.advance(); return; }
    if (!typing) this.hold += dt;
    if (this.skip && (this.hold > 0.05 || typing)) { this.shown = this.full.length; this.step(); } else if (this.auto && this.hold > 1 + this.full.length * 0.028) this.step();
  }
  close() { this.root.remove(); }
}

/** Rain, snow or petals over the stage. */
class Weather {
  readonly el: HTMLCanvasElement; private p: { x: number; y: number; s: number; a: number }[];
  constructor(readonly kind: string, parent: HTMLElement) {
    if (!['rain', 'snow', 'petals'].includes(kind)) throw new Error(`Unknown weather "${kind}". Use rain, snow, petals or none.`);
    this.el = h('canvas', 'weather', '', parent); this.el.width = 960; this.el.height = 540;
    this.p = Array.from({ length: kind === 'rain' ? 190 : 60 }, () => ({ x: rand.range(0, 960), y: rand.range(0, 540), s: rand.range(0.5, 1.4), a: rand.range(0, 6) }));
  }
  draw(dt: number) {
    const c = this.el.getContext('2d')!; c.clearRect(0, 0, 960, 540); c.strokeStyle = '#dbe8ff'; c.fillStyle = this.kind === 'snow' ? '#fff' : '#ffb7d2';
    for (const p of this.p) {
      const rain = this.kind === 'rain'; p.y += dt * p.s * (rain ? 900 : 60); p.x += dt * p.s * (rain ? -110 : 34 * Math.sin((p.a += dt * 1.6)) - 22);
      if (p.y > 560) { p.y = -20; p.x = rand.range(0, 1040); } if (p.x < -20) p.x += 1000;
      if (rain) { c.globalAlpha = 0.2 + p.s * 0.2; c.lineWidth = p.s; c.beginPath(); c.moveTo(p.x, p.y); c.lineTo(p.x + 3 * p.s, p.y - 24 * p.s); c.stroke(); }
      else { c.globalAlpha = 0.9; c.beginPath(); c.ellipse(p.x, p.y, 6 * p.s * (this.kind === 'snow' ? 0.5 : Math.abs(Math.cos(p.a)) * 0.7 + 0.3), 3.4 * p.s, p.a, 0, 7); c.fill(); }
    }
    c.globalAlpha = 1;
  }
}
