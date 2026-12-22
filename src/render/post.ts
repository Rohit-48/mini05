import * as THREE from 'three';
import { EffectComposer } from 'three/examples/jsm/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/examples/jsm/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/examples/jsm/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/examples/jsm/postprocessing/OutputPass.js';
import { ShaderPass } from 'three/examples/jsm/postprocessing/ShaderPass.js';
import { damp } from '../core/math';

export interface PostOptions {
  /** Glow strength, 0 to disable. */
  bloom?: number; bloomThreshold?: number;
  saturation?: number; contrast?: number; vignette?: number;
}
const frag = /* glsl */ `
uniform sampler2D tDiffuse; uniform vec2 center; uniform float aspect, time;
uniform float lines, impact, flash, aberration, saturation, contrast, vignette;
uniform vec3 lineColor, flashColor, impactInk, impactPaper;
varying vec2 vUv;
float hash(float n) { return fract(sin(n * 91.345) * 47453.5453); }
void main() {
  vec2 d = vUv - center;
  vec3 c = texture2D(tDiffuse, vUv).rgb;
  if (aberration > 0.001) {
    c.r = texture2D(tDiffuse, vUv + d * aberration * 0.03).r;
    c.b = texture2D(tDiffuse, vUv - d * aberration * 0.03).b;
  }
  float l = dot(c, vec3(0.299, 0.587, 0.114));
  c = mix(vec3(l), c, saturation);
  c = (c - 0.5) * contrast + 0.5;
  vec2 q = vec2(d.x * aspect, d.y);
  float r = length(q);
  c *= 1.0 - vignette * smoothstep(0.35, 1.15, r);
  // Drawn at 12 frames a second, like hand-made speed lines.
  float cell = floor((atan(q.y, q.x) / 6.28318 + 0.5) * 170.0), f = floor(time * 12.0);
  float n = hash(cell + f * 17.0);
  float edge = abs(fract((atan(q.y, q.x) / 6.28318 + 0.5) * 170.0) - 0.5) * 2.0;
  float start = 0.38 + hash(cell * 3.1 + f) * 0.4;
  float line = step(0.55, n) * smoothstep(start, start + 0.35, r) * step(edge, 0.85 * smoothstep(start, start + 0.6, r) + 0.1);
  c = mix(c, lineColor, line * lines);
  if (impact > 0.001) {
    float ink = step(0.42, l + line * 0.5);
    c = mix(c, mix(impactInk, impactPaper, ink), step(0.5, impact));
  }
  c = mix(c, flashColor, flash);
  gl_FragColor = vec4(c, 1.0);
}`;

/** Screen-wide anime effects: glow, speed lines, impact frames, flashes and colour grading. */
export class PostFx {
  private composer: EffectComposer;
  private pass = new RenderPass(new THREE.Scene(), new THREE.Camera());
  private bloom: UnrealBloomPass;
  private final: ShaderPass;
  private impactLeft = 0;
  private flashRate = 4;
  /** Set each step for sustained speed lines; it fades by itself. 0..1 */
  speedLines = 0;
  reducedMotion = matchMedia('(prefers-reduced-motion: reduce)').matches;

  constructor(renderer: THREE.WebGLRenderer, private o: PostOptions) {
    this.composer = new EffectComposer(renderer, new THREE.WebGLRenderTarget(1, 1, { type: THREE.HalfFloatType, samples: 4 }));
    this.bloom = new UnrealBloomPass(new THREE.Vector2(1, 1), o.bloom ?? 0.35, 0.5, o.bloomThreshold ?? 0.9);
    this.bloom.enabled = (o.bloom ?? 0.35) > 0;
    this.final = new ShaderPass(new THREE.ShaderMaterial({
      uniforms: {
        tDiffuse: { value: null }, center: { value: new THREE.Vector2(0.5, 0.5) }, aspect: { value: 1 }, time: { value: 0 },
        lines: { value: 0 }, impact: { value: 0 }, flash: { value: 0 }, aberration: { value: 0 },
        saturation: { value: o.saturation ?? 1.08 }, contrast: { value: o.contrast ?? 1.03 }, vignette: { value: o.vignette ?? 0.25 },
        lineColor: { value: new THREE.Color(1, 1, 1) }, flashColor: { value: new THREE.Color(1, 1, 1) },
        impactInk: { value: new THREE.Color(0, 0, 0) }, impactPaper: { value: new THREE.Color(1, 1, 1) },
      },
      vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }',
      fragmentShader: frag,
    }));
    for (const p of [this.pass, this.bloom, new OutputPass(), this.final]) this.composer.addPass(p);
  }
  private get u() { return this.final.uniforms as Record<string, { value: never }> as unknown as Record<string, { value: number }> & { center: { value: THREE.Vector2 }; flashColor: { value: THREE.Color }; impactInk: { value: THREE.Color }; impactPaper: { value: THREE.Color } }; }

  /** Black-and-white manga frame for a decisive hit. Skipped when the player prefers reduced motion. */
  impactFrame(seconds = 0.09, ink = '#000000', paper = '#ffffff') {
    if (this.reducedMotion) return;
    this.impactLeft = seconds;
    this.u.impactInk.value.setStyle(ink, THREE.LinearSRGBColorSpace); this.u.impactPaper.value.setStyle(paper, THREE.LinearSRGBColorSpace);
  }
  flash(color = '#ffffff', amount = 0.6, seconds = 0.25) {
    this.u.flashColor.value.setStyle(color, THREE.LinearSRGBColorSpace);
    this.u.flash.value = this.reducedMotion ? amount * 0.3 : amount;
    this.flashRate = amount / Math.max(0.01, seconds);
  }
  aberrate(amount = 1) { this.u.aberration.value = Math.max(this.u.aberration.value, amount); }
  /** Where speed lines converge, 0..1 from the bottom left. */
  focus(x: number, y: number) { this.u.center.value.set(x, y); }
  setGrade(g: Pick<PostOptions, 'saturation' | 'contrast' | 'vignette'>) { for (const [k, v] of Object.entries(g)) if (v !== undefined) this.u[k].value = v; }
  reset() {
    this.speedLines = 0; this.impactLeft = 0; this.focus(0.5, 0.5);
    this.u.flash.value = this.u.aberration.value = this.u.lines.value = 0;
    this.setGrade({ saturation: this.o.saturation ?? 1.08, contrast: this.o.contrast ?? 1.03, vignette: this.o.vignette ?? 0.25 });
  }

  resize(w: number, h: number, ratio: number) {
    this.composer.setPixelRatio(ratio); this.composer.setSize(w, h);
    this.u.aspect.value = w / h;
  }
  render(scene: THREE.Scene, camera: THREE.Camera, dt: number) {
    const u = this.u;
    u.time.value = (u.time.value + dt) % 1000;
    u.lines.value = damp(u.lines.value, this.speedLines * (this.reducedMotion ? 0.35 : 0.85), 14, dt);
    this.speedLines = damp(this.speedLines, 0, 6, dt);
    this.impactLeft -= dt; u.impact.value = this.impactLeft > 0 ? 1 : 0;
    u.flash.value = Math.max(0, u.flash.value - this.flashRate * dt);
    u.aberration.value = damp(u.aberration.value, 0, 7, dt);
    this.pass.scene = scene; this.pass.camera = camera;
    this.composer.render(dt);
  }
}
