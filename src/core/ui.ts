import type { Game } from './game';
import type { Scene } from './scene';

export function h<K extends keyof HTMLElementTagNameMap>(tag: K, cls = '', text = '', parent?: HTMLElement): HTMLElementTagNameMap[K] {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text) e.textContent = text;
  parent?.append(e);
  return e;
}

/** Slanted gauge with a delayed white "damage" trail. */
export class Bar {
  readonly el = h('div', 'kz-bar');
  private fill: HTMLElement; private trail: HTMLElement; private last = -1;
  constructor(parent: HTMLElement, color: string, width: string) {
    this.trail = h('b', '', '', this.el); this.fill = h('i', '', '', this.el);
    this.el.style.setProperty('--c', color); this.el.style.width = width; parent.append(this.el);
  }
  set(v: number) {
    v = Math.max(0, Math.min(1, v));
    if (v === this.last) return;
    this.last = v;
    this.fill.style.transform = this.trail.style.transform = `scaleX(${v})`;
  }
}

/** Buttons that work with mouse, touch, keyboard and gamepad. Call `update()` each step while it is shown. */
export class ButtonList {
  readonly buttons: HTMLButtonElement[];
  index = 0;
  private used = false;
  constructor(private game: Game, parent: HTMLElement, labels: string[], private pick: (i: number) => void) {
    this.buttons = labels.map((label, i) => {
      const b = h('button', '', label, parent);
      b.addEventListener('pointerenter', () => this.select(i));
      b.addEventListener('pointerdown', (e) => e.stopPropagation());
      b.addEventListener('click', (e) => { e.stopPropagation(); this.choose(i); });
      b.tabIndex = -1; // the engine handles focus, so Space cannot fire twice
      return b;
    });
    this.select(0, true);
  }
  private select(i: number, quiet = false) {
    if (i === this.index && !quiet) return;
    this.index = i;
    this.buttons.forEach((b, k) => b.classList.toggle('sel', k === i));
    if (!quiet) this.game.audio.play('blip', 2);
  }
  private choose(i: number) {
    if (this.used) return;
    this.used = true; this.game.audio.play('select'); this.pick(i);
  }
  update() {
    const { input } = this.game, n = this.buttons.length;
    if (input.pressed('down')) this.select((this.index + 1) % n);
    if (input.pressed('up')) this.select((this.index + n - 1) % n);
    if (input.pressed('confirm')) this.choose(this.index);
  }
}

export interface MenuItem { label: string; action: () => void }
/** Full-screen title, pause or result menu. */
export class Menu {
  readonly el: HTMLElement;
  private list: ButtonList;
  constructor(scene: Scene, title: string, text: string, items: MenuItem[]) {
    this.el = h('div', 'kz-menu live', '', scene.ui);
    h('h1', '', title, this.el);
    if (text) h('p', '', text, this.el);
    this.list = new ButtonList(scene.game, this.el, items.map((i) => i.label), (i) => { this.close(); items[i].action(); });
  }
  update() { this.list.update(); }
  close() { this.el.remove(); }
}
