import { clamp } from './math';

/**
 * Bindings are KeyboardEvent.code values ("KeyW", "Space"), "Mouse0".."Mouse2",
 * "Pad0".."Pad15" for gamepad buttons, or "PadX-", "PadX+", "PadY-", "PadY+" for the left stick.
 */
export type ActionMap = Record<string, string[]>;

export const defaultActions: ActionMap = {
  left: ['KeyA', 'ArrowLeft', 'Pad14', 'PadX-'],
  right: ['KeyD', 'ArrowRight', 'Pad15', 'PadX+'],
  up: ['KeyW', 'ArrowUp', 'Pad12', 'PadY-'],
  down: ['KeyS', 'ArrowDown', 'Pad13', 'PadY+'],
  jump: ['Space', 'Pad0'],
  attack: ['KeyJ', 'Mouse0', 'Pad2'],
  dash: ['ShiftLeft', 'KeyK', 'Mouse2', 'Pad1'],
  special: ['KeyQ', 'KeyL', 'Pad3'],
  lock: ['Tab', 'Mouse1', 'Pad11'],
  confirm: ['Enter', 'Space', 'Pad0'],
  pause: ['Escape', 'KeyP', 'Pad9'],
};

export interface TouchLayout { stick?: boolean; buttons?: { action: string; label: string }[] }

export class Input {
  private raw = new Set<string>();
  private queuedDown = new Set<string>();
  private down = new Set<string>();
  private hit = new Set<string>();
  private up = new Set<string>();
  private lastHit = new Map<string, number>();
  private taken = new Map<string, number>();
  private pad = new Map<string, number>();
  private keepEdges = false;
  private clock = 0;
  private mouseAcc = { x: 0, y: 0 };
  private touchStick = { x: 0, y: 0 };
  private abort = new AbortController();
  /** Mouse (or right stick / touch drag) movement since the last step. */
  look = { x: 0, y: 0 };
  /** Pointer position inside the canvas, 0..1 from the top left. */
  pointer = { x: 0.5, y: 0.5 };
  lastDevice: 'keyboard' | 'gamepad' | 'touch' = 'keyboard';

  constructor(public actions: ActionMap, private el: HTMLElement) {
    const opt = { signal: this.abort.signal };
    const press = (c: string) => { this.raw.add(c); this.queuedDown.add(c); };
    window.addEventListener('keydown', (e) => {
      if (isTyping(e)) return;
      if (['Tab', 'Space', 'ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.code)) e.preventDefault();
      if (!e.repeat) press(e.code);
      this.lastDevice = 'keyboard';
    }, opt);
    window.addEventListener('keyup', (e) => this.raw.delete(e.code), opt);
    window.addEventListener('blur', () => this.raw.clear(), opt);
    el.addEventListener('pointerdown', (e) => {
      if (e.pointerType === 'mouse') press(`Mouse${e.button}`);
    }, opt);
    window.addEventListener('pointerup', (e) => { if (e.pointerType === 'mouse') this.raw.delete(`Mouse${e.button}`); }, opt);
    el.addEventListener('contextmenu', (e) => e.preventDefault(), opt);
    window.addEventListener('pointermove', (e) => {
      const r = el.getBoundingClientRect();
      this.pointer.x = (e.clientX - r.left) / r.width;
      this.pointer.y = (e.clientY - r.top) / r.height;
      if (document.pointerLockElement) this.addLook(e.movementX, e.movementY);
    }, opt);
  }
  destroy() { this.abort.abort(); }

  /** Hide the cursor and steer the camera with the mouse. Browsers need a click or key press first. */
  lockPointer() {
    if (this.lastDevice === 'touch' || document.pointerLockElement) return;
    // Rejects when there was no recent user gesture; the next click tries again.
    Promise.resolve(this.el.requestPointerLock?.()).catch(() => {});
  }
  unlockPointer() { if (document.pointerLockElement) document.exitPointerLock(); }
  private addLook(x: number, y: number) { this.mouseAcc.x += x; this.mouseAcc.y += y; }

  /** Called by the game once per fixed step. */
  step(dt: number) {
    this.clock += dt;
    this.pollPad(dt);
    if (!this.keepEdges) { this.hit.clear(); this.up.clear(); }
    this.keepEdges = false;
    for (const name in this.actions) {
      const codes = this.actions[name];
      // queuedDown catches taps that start and end between two steps.
      const tapped = codes.some((c) => this.queuedDown.has(c));
      const on = tapped || codes.some((c) => this.raw.has(c) || (this.pad.get(c) ?? 0) > 0.5);
      if (on && (tapped || !this.down.has(name))) { this.hit.add(name); this.lastHit.set(name, this.clock); }
      if (!on && this.down.has(name)) this.up.add(name);
      if (on) this.down.add(name); else this.down.delete(name);
    }
    this.queuedDown.clear();
    this.look = { ...this.mouseAcc };
    this.mouseAcc = { x: 0, y: 0 };
  }
  /** Keep this step's presses for the next step (used while hit-stop freezes the world). */
  holdEdges() { this.keepEdges = true; }

  held(a: string) { return this.down.has(a); }
  pressed(a: string) { return this.hit.has(a); }
  released(a: string) { return this.up.has(a); }
  /** True if the action was pressed in the last `window` seconds. Reading it uses it up. */
  buffered(a: string, window = 0.15) {
    const t = this.lastHit.get(a);
    if (t === undefined || this.clock - t > window) return false;
    this.lastHit.delete(a); this.taken.set(a, t);
    return true;
  }
  /** Put a buffered press back, when the game could not use it yet. It does not extend the window. */
  unbuffer(a: string) { const t = this.taken.get(a); if (t !== undefined) this.lastHit.set(a, t); }
  /** Movement as a vector no longer than 1. y is positive for "up" / forward. */
  move() {
    const v = (a: string) => {
      let m = this.down.has(a) ? 1 : 0;
      const padCodes = this.actions[a]?.filter((c) => c.startsWith('PadX') || c.startsWith('PadY')) ?? [];
      const analog = Math.max(0, ...padCodes.map((c) => this.pad.get(c) ?? 0));
      const keyed = this.actions[a]?.some((c) => this.raw.has(c));
      if (analog > 0 && !keyed) m = analog;
      return m;
    };
    let x = v('right') - v('left') + this.touchStick.x;
    let y = v('up') - v('down') + this.touchStick.y;
    const l = Math.hypot(x, y);
    if (l > 1) { x /= l; y /= l; }
    return { x, y };
  }
  /** Press or release an action from code: touch buttons, tests, replays. */
  virtual(action: string, on: boolean) {
    const code = `Virtual:${action}`;
    const list = (this.actions[action] ??= []);
    if (!list.includes(code)) list.push(code);
    if (on) { this.raw.add(code); this.queuedDown.add(code); } else this.raw.delete(code);
  }

  private pollPad(dt: number) {
    this.pad.clear();
    const p = navigator.getGamepads?.().find((g) => g?.connected);
    if (!p) return;
    p.buttons.forEach((b, i) => { this.pad.set(`Pad${i}`, b.value); if (b.pressed) this.lastDevice = 'gamepad'; });
    const dz = (v = 0) => (Math.abs(v) < 0.18 ? 0 : v);
    const [x, y, rx, ry] = [dz(p.axes[0]), dz(p.axes[1]), dz(p.axes[2]), dz(p.axes[3])];
    if (x || y) this.lastDevice = 'gamepad';
    this.pad.set('PadX-', clamp(-x)); this.pad.set('PadX+', clamp(x));
    this.pad.set('PadY-', clamp(-y)); this.pad.set('PadY+', clamp(y));
    if (rx || ry) this.addLook(rx * 1000 * dt, ry * 700 * dt);
  }

  /** On-screen stick and buttons for phones. Dragging the empty area turns the camera. */
  buildTouch(root: HTMLElement, layout: TouchLayout) {
    const wrap = document.createElement('div');
    wrap.className = 'kz-touch';
    root.append(wrap);
    const track = (el: HTMLElement, fn: (x: number, y: number, on: boolean, dx: number, dy: number) => void) => {
      let id = -1, lx = 0, ly = 0;
      el.addEventListener('pointerdown', (e) => {
        if (id !== -1) return;
        id = e.pointerId; el.setPointerCapture(id); [lx, ly] = [e.clientX, e.clientY];
        this.lastDevice = 'touch'; fn(e.clientX, e.clientY, true, 0, 0); e.preventDefault();
      });
      el.addEventListener('pointermove', (e) => {
        if (e.pointerId !== id) return;
        fn(e.clientX, e.clientY, true, e.clientX - lx, e.clientY - ly); [lx, ly] = [e.clientX, e.clientY];
      });
      const end = (e: PointerEvent) => { if (e.pointerId === id) { id = -1; fn(0, 0, false, 0, 0); } };
      el.addEventListener('pointerup', end); el.addEventListener('pointercancel', end);
    };
    track(wrap, (_x, _y, _on, dx, dy) => this.addLook(dx * 2, dy * 2));
    if (layout.stick !== false) {
      const base = document.createElement('div'); base.className = 'kz-stick';
      const knob = document.createElement('i'); base.append(knob); wrap.append(base);
      base.addEventListener('pointerdown', (e) => e.stopPropagation());
      track(base, (x, y, on) => {
        const r = base.getBoundingClientRect();
        let sx = on ? (x - r.left - r.width / 2) / (r.width / 2) : 0;
        let sy = on ? (y - r.top - r.height / 2) / (r.height / 2) : 0;
        const l = Math.max(1, Math.hypot(sx, sy)); sx /= l; sy /= l;
        this.touchStick = { x: sx, y: -sy };
        knob.style.transform = `translate(${sx * 36}px, ${sy * 36}px)`;
      });
    }
    const pad = document.createElement('div'); pad.className = 'kz-buttons'; wrap.append(pad);
    for (const b of layout.buttons ?? []) {
      const el = document.createElement('button'); el.textContent = b.label; pad.append(el);
      el.addEventListener('pointerdown', (e) => e.stopPropagation());
      track(el, (_x, _y, on, dx, dy) => {
        const was = el.classList.contains('on');
        el.classList.toggle('on', on);
        if (on !== was && dx === 0 && dy === 0) this.virtual(b.action, on);
      });
    }
  }
}

function isTyping(e: KeyboardEvent) {
  const t = e.target as HTMLElement | null;
  return !!t && (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.isContentEditable);
}
