import * as THREE from 'three';
import { Input, defaultActions, type ActionMap, type TouchLayout } from './input';
import { AudioSystem } from './audio';
import { SaveStore } from './save';
import type { Scene } from './scene';
import { Fx } from '../render/fx';
import { PostFx, type PostOptions } from '../render/post';
import { installStyles } from './styles';
import { DebugOverlay } from './debug';

export interface GameOptions {
  /** '3d', '2d', or 'none' for games drawn entirely in HTML such as visual novels. */
  mode?: '3d' | '2d' | 'none';
  /** Name for saves. Keep it unique per game. */
  name: string;
  parent?: HTMLElement;
  /** Extra or replacement key bindings. */
  actions?: ActionMap;
  post?: PostOptions;
  /** Upper limit for sharpness on high-density screens. */
  maxPixelRatio?: number;
  /** Lower the resolution automatically when the frame rate drops. Default true. */
  adaptive?: boolean;
  touch?: TouchLayout;
}

const STEP = 1 / 60;

export class Game {
  readonly renderer: THREE.WebGLRenderer | null = null;
  readonly post: PostFx | null = null;
  readonly canvas = document.createElement('canvas');
  readonly el = document.createElement('div');
  readonly input: Input;
  readonly audio = new AudioSystem();
  readonly save: SaveStore;
  scene: Scene | null = null;
  paused = false;
  /** Stop following real time, so only advance() moves the game. For tests and recording. */
  manual = false;
  /** 1 is normal, 0.3 is slow motion. */
  timeScale = 1;
  fps = 60;
  width = 1; height = 1;
  private freeze = 0;
  private acc = 0;
  private last = 0;
  private slow = 0;
  private ratio: number;
  private fader = document.createElement('div');
  private switching = false;
  private raf = 0;
  private debug: DebugOverlay;

  constructor(readonly options: GameOptions) {
    installStyles();
    this.el.className = 'kz-game';
    this.canvas.className = 'kz-canvas';
    this.fader.className = 'kz-fade';
    this.el.append(this.canvas, this.fader);
    (options.parent ?? document.body).append(this.el);
    this.save = new SaveStore(options.name);
    this.input = new Input({ ...structuredClone(defaultActions), ...options.actions }, this.el);
    this.ratio = Math.min(devicePixelRatio, options.maxPixelRatio ?? 2);
    if (options.mode !== 'none') {
      try {
        this.renderer = new THREE.WebGLRenderer({ canvas: this.canvas, powerPreference: 'high-performance' });
      } catch (e) {
        this.fail('This game needs WebGL 2, which this browser or graphics driver does not provide.');
        throw e;
      }
      this.renderer.shadowMap.enabled = options.mode !== '2d';
      this.renderer.shadowMap.type = THREE.PCFShadowMap;
      this.post = new PostFx(this.renderer, options.post ?? {});
    }
    if (options.touch && matchMedia('(pointer: coarse)').matches) this.input.buildTouch(this.el, options.touch);
    this.debug = new DebugOverlay(this);
    new ResizeObserver(() => this.resize()).observe(this.el);
    this.resize();
    // Handy in the browser console, and used by the automated browser tests.
    (globalThis as { kaze?: Game }).kaze = this;
  }

  /** Show the first scene and start the loop. */
  async run(scene: Scene) {
    this.fader.style.opacity = '1';
    this.last = performance.now();
    this.raf = requestAnimationFrame(this.frame);
    await this.go(scene, 0.5);
  }
  /** Fade to another scene. Calls made while a switch is under way are ignored. */
  async go(next: Scene, fade = 0.35, color = '#0b0a14') {
    if (this.switching) return;
    this.switching = true;
    try {
      this.fader.style.transition = `opacity ${fade}s`;
      this.fader.style.background = color;
      if (this.scene) { this.fader.style.opacity = '1'; await wait(fade); }
      this.scene?._dispose();
      this.scene = null;
      this.timeScale = 1; this.freeze = 0; this.paused = false;
      this.post?.reset();
      next.game = this;
      next.fx = new Fx(next);
      next.ui = document.createElement('div');
      next.ui.className = 'kz-ui';
      this.el.insertBefore(next.ui, this.fader);
      await next.load();
      next.start();
      this.scene = next;
      this.resize();
      this.fader.style.opacity = '0';
    } catch (e) {
      this.fail(`Could not start the scene: ${e instanceof Error ? e.message : String(e)}`);
      throw e;
    } finally { this.switching = false; }
  }
  /** Freeze the world briefly so a hit feels heavy. Button presses are kept. */
  hitStop(seconds: number) { this.freeze = Math.max(this.freeze, seconds); }
  /** Slow motion measured in real seconds. */
  slowMo(scale: number, seconds: number) {
    this.timeScale = scale; this.slow = seconds;
  }

  private frame = (now: number) => {
    this.raf = requestAnimationFrame(this.frame);
    const real = Math.min(0.1, Math.max(0, (now - this.last) / 1000));
    this.last = now;
    if (this.manual) return;
    if (real > 0) this.fps += (1 / real - this.fps) * 0.05;
    this.acc += real;
    while (this.acc >= STEP) { this.acc -= STEP; this.tick(); }
    this.draw(real);
    this.adapt(real);
  };
  private tick() {
    this.input.step(STEP);
    this.debug.tick();
    const s = this.scene;
    if (!s) return;
    if (this.slow > 0 && (this.slow -= STEP) <= 0) this.timeScale = 1;
    if (this.paused) { s.pausedUpdate(STEP); return; }
    if (this.freeze > 0) { this.freeze -= STEP; this.input.holdEdges(); return; }
    s._step(STEP * this.timeScale);
  }
  private draw(dt: number) {
    const s = this.scene;
    if (!s) return;
    const still = this.paused || this.freeze > 0;
    s._render(still ? 0 : dt * this.timeScale, still ? 1 : this.acc / STEP);
    this.debug.draw();
    this.post?.render(s.root, s.camera, dt);
  }
  /** Run the simulation without waiting for real time. For tests and tools. */
  advance(seconds: number, draw = true) { for (let i = Math.round(seconds / STEP); i > 0; i--) this.tick(); if (draw) this.draw(STEP); }

  private slowFrames = 0;
  private adapt(dt: number) {
    if (!this.renderer || this.options.adaptive === false || document.hidden) return;
    this.slowFrames = dt > 1 / 42 ? this.slowFrames + 1 : Math.max(0, this.slowFrames - 2);
    if (this.slowFrames > 45 && this.ratio > 0.6) { this.ratio = Math.max(0.6, this.ratio * 0.8); this.slowFrames = 0; this.resize(); }
  }
  private resize() {
    this.width = Math.max(1, this.el.clientWidth); this.height = Math.max(1, this.el.clientHeight);
    this.renderer?.setPixelRatio(this.ratio);
    this.renderer?.setSize(this.width, this.height, false);
    this.post?.resize(this.width, this.height, this.ratio);
    const cam = this.scene?.camera;
    if (cam instanceof THREE.PerspectiveCamera) { cam.aspect = this.width / this.height; cam.updateProjectionMatrix(); }
    if (cam instanceof THREE.OrthographicCamera) {
      const h = cam.top - cam.bottom, w = (h * this.width) / this.height;
      cam.left = -w / 2; cam.right = w / 2; cam.updateProjectionMatrix();
    }
  }
  private fail(message: string) {
    const d = document.createElement('div'); d.className = 'kz-error'; d.textContent = message; this.el.append(d);
  }
  destroy() {
    cancelAnimationFrame(this.raf);
    this.scene?._dispose(); this.scene = null;
    this.audio.music(null); this.input.destroy(); this.renderer?.dispose(); this.el.remove();
  }
}
const wait = (s: number) => new Promise((r) => setTimeout(r, s * 1000));
