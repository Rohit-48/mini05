import * as THREE from 'three';

const ramps = new Map<number, THREE.DataTexture>();
/** Light steps for cel shading. 2 is flat TV-anime shading, 3 adds a mid tone. */
function ramp(steps: number) {
  let t = ramps.get(steps);
  if (!t) {
    const n = 32, data = new Uint8Array(n);
    for (let i = 0; i < n; i++) {
      // Light coming from behind the surface maps to the lower half: keep it dark.
      const lit = Math.max(0, (i / (n - 1)) * 2 - 1);
      data[i] = i < n / 2 + 1 ? 0 : Math.round((Math.min(steps - 1, 1 + Math.floor(lit * (steps - 1) * 1.25)) / (steps - 1)) * 255);
    }
    t = new THREE.DataTexture(data, n, 1, THREE.RedFormat);
    t.minFilter = t.magFilter = THREE.NearestFilter;
    t.needsUpdate = true;
    ramps.set(steps, t);
  }
  return t;
}

export interface ToonOptions {
  color?: THREE.ColorRepresentation; map?: THREE.Texture; steps?: number;
  /** Bright edge light, 0 to turn off. */
  rim?: number; rimColor?: THREE.ColorRepresentation;
  emissive?: THREE.ColorRepresentation; glow?: number;
  side?: THREE.Side; transparent?: boolean; opacity?: number; vertexColors?: boolean;
}

/** Cel-shaded material with rim light and a hit-flash control. */
export class ToonMaterial extends THREE.MeshToonMaterial {
  readonly rim = { value: 0.35 };
  readonly rimColor = { value: new THREE.Color('#ffd9ec') };
  readonly flash = { value: 0 };
  readonly flashColor = { value: new THREE.Color('#ffffff') };

  constructor(o: ToonOptions = {}) {
    super({
      color: o.color ?? '#ffffff', gradientMap: ramp(o.steps ?? 3), side: o.side ?? THREE.FrontSide,
      transparent: o.transparent ?? false, opacity: o.opacity ?? 1, vertexColors: o.vertexColors ?? false,
      emissive: o.emissive ?? '#000000', emissiveIntensity: o.glow ?? 1,
      ...(o.map ? { map: o.map } : {}),
    });
    this.rim.value = o.rim ?? 0.35;
    if (o.rimColor) this.rimColor.value.set(o.rimColor);
    this.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { kzRim: this.rim, kzRimColor: this.rimColor, kzFlash: this.flash, kzFlashColor: this.flashColor });
      s.fragmentShader = s.fragmentShader
        .replace('#include <common>', '#include <common>\nuniform float kzRim, kzFlash; uniform vec3 kzRimColor, kzFlashColor;')
        .replace('#include <opaque_fragment>', `
          float kzEdge = 1.0 - saturate(dot(normal, normalize(vViewPosition)));
          outgoingLight += kzRimColor * kzRim * smoothstep(0.64, 0.7, kzEdge) * smoothstep(-0.2, 0.5, normal.y);
          outgoingLight = mix(outgoingLight, kzFlashColor, kzFlash);
          #include <opaque_fragment>`);
    };
  }
  override customProgramCacheKey() { return 'kaze-toon'; }
}
export const toon = (o: ToonOptions | THREE.ColorRepresentation = {}) =>
  new ToonMaterial(typeof o === 'object' && !(o instanceof THREE.Color) ? o : { color: o });

/** Flash every toon material under an object (0..1), for example when it is hit. */
export function setFlash(o: THREE.Object3D, amount: number, color?: THREE.ColorRepresentation) {
  o.traverse((m) => {
    const mat = (m as THREE.Mesh).material;
    for (const x of Array.isArray(mat) ? mat : [mat]) if (x instanceof ToonMaterial) {
      x.flash.value = amount;
      if (color !== undefined) x.flashColor.value.set(color);
    }
  });
}

const outlineVert = /* glsl */ `
#include <common>
#include <skinning_pars_vertex>
#include <fog_pars_vertex>
attribute vec3 outlineNormal;
uniform float thickness;
void main() {
  vec3 objectNormal = outlineNormal;
  #include <skinbase_vertex>
  #include <skinnormal_vertex>
  #include <begin_vertex>
  #include <skinning_vertex>
  vec4 mvPosition = modelViewMatrix * vec4(transformed, 1.0);
  vec3 n = normalize(normalMatrix * objectNormal);
  // Grow a little with distance so lines stay readable without swallowing far-away characters.
  mvPosition.xyz += n * thickness * (0.55 + 0.09 * clamp(-mvPosition.z, 1.0, 26.0));
  gl_Position = projectionMatrix * mvPosition;
  #include <fog_vertex>
}`;
const outlineFrag = /* glsl */ `
#include <common>
#include <fog_pars_fragment>
uniform vec3 color;
void main() { gl_FragColor = vec4(color, 1.0);
  #include <fog_fragment>
}`;

/** Outline normals averaged across split vertices, so hard edges don't tear the line open. */
function smoothNormals(g: THREE.BufferGeometry) {
  if (g.getAttribute('outlineNormal')) return;
  if (!g.getAttribute('normal')) g.computeVertexNormals();
  const p = g.getAttribute('position'), n = g.getAttribute('normal');
  const sums = new Map<string, number[]>(), keys: string[] = [];
  for (let i = 0; i < p.count; i++) {
    const k = `${Math.round(p.getX(i) * 1e4)},${Math.round(p.getY(i) * 1e4)},${Math.round(p.getZ(i) * 1e4)}`;
    keys.push(k);
    const s = sums.get(k) ?? [0, 0, 0];
    s[0] += n.getX(i); s[1] += n.getY(i); s[2] += n.getZ(i);
    sums.set(k, s);
  }
  const out = new Float32Array(p.count * 3);
  keys.forEach((k, i) => { const s = sums.get(k)!, l = Math.hypot(...s) || 1; for (let c = 0; c < 3; c++) out[i * 3 + c] = s[c] / l; });
  g.setAttribute('outlineNormal', new THREE.BufferAttribute(out, 3));
}

/** Add ink lines around every mesh under `root`. Set `mesh.userData.noOutline = true` to skip one. */
export function addOutlines(root: THREE.Object3D, thickness = 0.012, color: THREE.ColorRepresentation = '#241a36') {
  const mat = new THREE.ShaderMaterial({
    vertexShader: outlineVert, fragmentShader: outlineFrag, side: THREE.BackSide, fog: true,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { thickness: { value: thickness }, color: { value: new THREE.Color(color) } }]),
  });
  const meshes: THREE.Mesh[] = [];
  root.traverse((o) => { if ((o as THREE.Mesh).isMesh && !o.userData.noOutline && !(o as THREE.InstancedMesh).isInstancedMesh) meshes.push(o as THREE.Mesh); });
  for (const m of meshes) {
    smoothNormals(m.geometry);
    let line: THREE.Mesh;
    if ((m as THREE.SkinnedMesh).isSkinnedMesh) {
      const s = m as THREE.SkinnedMesh, l = new THREE.SkinnedMesh(m.geometry, mat);
      l.bind(s.skeleton, s.bindMatrix);
      line = l;
    } else line = new THREE.Mesh(m.geometry, mat);
    line.userData.noOutline = true;
    line.frustumCulled = m.frustumCulled;
    m.userData.outline = line;
    m.add(line);
  }
}

/** Replace standard materials on an imported model with toon ones, keeping textures and colours. */
export function toonify(root: THREE.Object3D, opts: Omit<ToonOptions, 'color' | 'map'> = {}) {
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    m.castShadow = m.receiveShadow = true;
    const conv = (x: THREE.Material) => {
      const s = x as THREE.MeshStandardMaterial;
      return new ToonMaterial({ color: s.color, map: s.map ?? undefined, side: s.side, transparent: s.transparent, opacity: s.opacity, vertexColors: s.vertexColors, emissive: s.emissive, ...opts });
    };
    m.material = Array.isArray(m.material) ? m.material.map(conv) : conv(m.material);
  });
}

/** Sun with shadows plus coloured fill light: the usual anime outdoor setup. */
export function animeLights(scene: THREE.Scene, o: { sun?: THREE.ColorRepresentation; sky?: THREE.ColorRepresentation; ground?: THREE.ColorRepresentation; intensity?: number; fill?: number; direction?: [number, number, number]; area?: number } = {}) {
  const fill = new THREE.HemisphereLight(o.sky ?? '#b9c8ff', o.ground ?? '#8a6a9a', o.fill ?? 1.7);
  const sun = new THREE.DirectionalLight(o.sun ?? '#fff1d6', o.intensity ?? 2.4);
  const offset = new THREE.Vector3(...(o.direction ?? [6, 12, 7])).normalize().multiplyScalar(30);
  const a = o.area ?? 16;
  sun.castShadow = true;
  sun.shadow.mapSize.set(2048, 2048);
  Object.assign(sun.shadow.camera, { left: -a, right: a, top: a, bottom: -a, near: 1, far: 70 });
  sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.03;
  sun.position.copy(offset);
  scene.add(fill, sun, sun.target);
  return {
    fill, sun,
    /** Keep the shadow area centred on the player. */
    follow(p: THREE.Vector3) {
      // Snap to whole units so shadow edges don't crawl while moving.
      sun.target.position.set(Math.round(p.x), 0, Math.round(p.z));
      sun.position.copy(sun.target.position).add(offset);
    },
  };
}
