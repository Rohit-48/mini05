import * as THREE from 'three';
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js';
import { Rng, TAU } from '../core/math';
import { toon } from './toon';

export interface SkyOptions { top?: string; middle?: string; horizon?: string; cloud?: string; cloudShade?: string; cover?: number; sun?: [number, number, number]; sunColor?: string; sunSize?: number; stars?: number }

/** Painted sky dome: gradient, flat-shaded clouds, sun or moon, stars. Update `time` to drift the clouds. */
export function createSky(o: SkyOptions = {}) {
  const u = {
    time: { value: 0 }, top: { value: new THREE.Color(o.top ?? '#2f7de0') }, middle: { value: new THREE.Color(o.middle ?? '#7cc4ff') },
    horizon: { value: new THREE.Color(o.horizon ?? '#dff3ff') }, cloud: { value: new THREE.Color(o.cloud ?? '#ffffff') },
    shade: { value: new THREE.Color(o.cloudShade ?? '#b9cdf2') }, cover: { value: o.cover ?? 0.5 },
    sun: { value: new THREE.Vector3(...(o.sun ?? [0.4, 0.5, 0.8])).normalize() }, sunColor: { value: new THREE.Color(o.sunColor ?? '#fff6d8') },
    sunSize: { value: o.sunSize ?? 0.05 }, stars: { value: o.stars ?? 0 },
  };
  const m = new THREE.Mesh(new THREE.SphereGeometry(180, 32, 20), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, uniforms: u,
    vertexShader: 'varying vec3 d; void main(){ d = position; vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.0); gl_Position = p; }',
    fragmentShader: /* glsl */ `
      varying vec3 d; uniform float time, cover, sunSize, stars; uniform vec3 top, middle, horizon, cloud, shade, sun, sunColor;
      float h(vec2 p){ p = fract(p * vec2(123.34, 345.45)); p += dot(p, p + 34.345); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 5; i++) { s += a * n(p); p = p * 2.03 + 7.1; a *= 0.5; } return s; }
      void main(){
        vec3 v = normalize(d); float y = max(0.0, v.y);
        vec3 c = mix(horizon, middle, smoothstep(0.0, 0.22, y)); c = mix(c, top, smoothstep(0.15, 0.8, y));
        vec2 g = v.xz / (abs(v.y) + 0.3) * 24.0; vec2 cell = floor(g);
        float s = step(0.965, h(cell)) * smoothstep(0.16, 0.0, length(fract(g) - 0.5)) * (0.6 + 0.4 * sin(time * 3.0 + h(cell + 3.0) * 40.0));
        c += s * stars * smoothstep(0.05, 0.3, y);
        float sd = distance(v, sun);
        c += sunColor * 0.35 * exp(-sd * 5.0);
        c = mix(c, sunColor * 1.05, smoothstep(sunSize, sunSize - 0.004, sd));
        if (v.y > 0.0) {
          vec2 p = v.xz / (v.y + 0.22) * 1.5 + vec2(time * 0.012, 0.0);
          float f = fbm(p), lit = fbm(p + sun.xz * 0.16);
          float edge = 1.0 - cover * 0.95;
          float mask = smoothstep(edge, edge + 0.035, f) * smoothstep(0.02, 0.16, v.y) * smoothstep(sunSize, sunSize * 1.7, sd); // clouds part around the sun or moon
          vec3 cc = mix(shade, cloud, step(0.0, f - lit + 0.015));
          c = mix(c, cc, mask * 0.92);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  }));
  m.frustumCulled = false; m.renderOrder = -10;
  return { mesh: m, time: u.time };
}

/** A field of wind-blown grass that bends away from `pusher`. */
export function createGrass(o: { radius: number; count?: number; base?: string; tip?: string; height?: number; seed?: number; allow?: (x: number, z: number) => boolean }) {
  const rng = new Rng(o.seed ?? 7), H = o.height ?? 0.42, n = o.count ?? 9000;
  const blade = new THREE.BufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute([-0.035, 0, 0, 0.035, 0, 0, -0.022, H * 0.5, 0, 0.022, H * 0.5, 0, 0, H, 0], 3));
  blade.setIndex([0, 1, 2, 1, 3, 2, 2, 3, 4]);
  const u = { time: { value: 0 }, pusher: { value: new THREE.Vector3(0, -99, 0) }, base: { value: new THREE.Color(o.base ?? '#4a9e5c') }, tip: { value: new THREE.Color(o.tip ?? '#b8ec8a') }, H: { value: H } };
  const mat = new THREE.ShaderMaterial({
    side: THREE.DoubleSide, fog: true, uniforms: { ...THREE.UniformsUtils.clone(THREE.UniformsLib.fog), ...u },
    vertexShader: /* glsl */ `
      #include <fog_pars_vertex>
      uniform float time, H; uniform vec3 pusher; varying float vK; varying float vTone;
      void main(){
        vec4 w = modelMatrix * instanceMatrix * vec4(position, 1.0); vec3 o = (modelMatrix * instanceMatrix * vec4(0,0,0,1)).xyz;
        vK = position.y / H; float gust = sin(time * 1.6 + o.x * 0.35 + o.z * 0.25);
        vTone = 0.5 + 0.5 * gust;
        w.x += (gust * 0.13 + sin(time * 4.0 + o.x * 3.0) * 0.03) * vK * vK;
        vec2 away = o.xz - pusher.xz; float l = length(away);
        w.xz += normalize(away + 0.001) * smoothstep(0.9, 0.0, l) * 0.4 * vK; w.y -= smoothstep(0.9, 0.0, l) * 0.2 * vK;
        vec4 mvPosition = viewMatrix * w; gl_Position = projectionMatrix * mvPosition;
        #include <fog_vertex>
      }`,
    fragmentShader: /* glsl */ `
      #include <common>
      #include <fog_pars_fragment>
      uniform vec3 base, tip; varying float vK, vTone;
      void main(){ gl_FragColor = vec4(mix(base, tip, step(0.55, vK) * 0.5 + vK * (0.25 + vTone * 0.25)), 1.0);
        #include <fog_fragment>
      }`,
  });
  const mesh = new THREE.InstancedMesh(blade, mat, n), m = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0);
  let made = 0;
  for (let tries = 0; made < n && tries < n * 4; tries++) {
    const a = rng.next() * TAU, r = Math.sqrt(rng.next()) * o.radius, x = Math.cos(a) * r, z = Math.sin(a) * r;
    if (o.allow && !o.allow(x, z)) continue;
    const s = rng.range(0.6, 1.35);
    m.compose(new THREE.Vector3(x, 0, z), q.setFromAxisAngle(up, rng.next() * TAU), new THREE.Vector3(1, s, 1));
    mesh.setMatrixAt(made++, m);
  }
  mesh.count = made; mesh.frustumCulled = false;
  return { mesh, time: u.time, pusher: u.pusher };
}

/** Tube that narrows to a point: hair, horns, tails and branches. */
export function taper(points: THREE.Vector3[], radius: number, o: { flat?: number; segments?: number; sides?: number; power?: number; tip?: number } = {}) {
  const curve = new THREE.CatmullRomCurve3(points), seg = o.segments ?? 8, sides = o.sides ?? 6;
  const frames = curve.computeFrenetFrames(seg), pos: number[] = [], idx: number[] = [], v = new THREE.Vector3();
  for (let i = 0; i <= seg; i++) {
    const t = i / seg, c = curve.getPointAt(t), r = radius * Math.max(o.tip ?? 0.02, (1 - t) ** (o.power ?? 0.75) * Math.min(1, 0.7 + t * 2));
    for (let s = 0; s < sides; s++) {
      const a = (s / sides) * TAU;
      v.copy(c).addScaledVector(frames.normals[i], Math.cos(a) * r).addScaledVector(frames.binormals[i], Math.sin(a) * r * (o.flat ?? 1));
      pos.push(v.x, v.y, v.z);
      if (i < seg) { const n = (s + 1) % sides, b = i * sides; idx.push(b + s, b + n, b + sides + s, b + n, b + sides + n, b + sides + s); }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setIndex(idx); g.computeVertexNormals();
  return g;
}

/** Stylised tree with puffy cel-shaded foliage. */
export function createTree(o: { seed?: number; height?: number; leaf?: string; trunk?: string } = {}) {
  const rng = new Rng(o.seed ?? 1), H = o.height ?? 4.5, g = new THREE.Group();
  const lean = rng.range(-0.4, 0.4), V = THREE.Vector3;
  const trunk = [taper([new V(0, -0.1, 0), new V(lean * 0.4, H * 0.35, 0.1), new V(lean, H * 0.75, 0)], H * 0.055, { tip: 0.35, sides: 8 })];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * TAU + rng.next();
    trunk.push(taper([new V(lean * 0.5, H * 0.42, 0), new V(lean * 0.7 + Math.cos(a) * H * 0.16, H * 0.6, Math.sin(a) * H * 0.16), new V(lean + Math.cos(a) * H * 0.3, H * 0.75, Math.sin(a) * H * 0.3)], H * 0.028, { sides: 5 }));
  }
  const puffs: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 11; i++) {
    const a = i * 2.4, r = i === 0 ? 0 : H * rng.range(0.16, 0.34), s = H * rng.range(0.15, 0.24);
    const b = new THREE.IcosahedronGeometry(s, 2), p = b.getAttribute('position');
    for (let k = 0; k < p.count; k++) {
      const v = new V().fromBufferAttribute(p, k), w = 1 + 0.1 * Math.sin(v.x * 9 / s * 0.5) * Math.cos(v.z * 8 / s * 0.5 + v.y * 5 / s * 0.5);
      p.setXYZ(k, v.x * w * 1.15, v.y * w * 0.8, v.z * w * 1.15);
    }
    // Rounded normals make each puff shade as one soft ball instead of facets.
    const bn = b.getAttribute('normal');
    for (let k = 0; k < p.count; k++) { const v = new V(p.getX(k), p.getY(k) * 1.4, p.getZ(k)).normalize(); bn.setXYZ(k, v.x, v.y, v.z); }
    b.translate(lean + Math.cos(a) * r, H * rng.range(0.72, 0.95) + (i === 0 ? H * 0.1 : 0), Math.sin(a) * r);
    puffs.push(b);
  }
  const wood = new THREE.Mesh(mergeGeometries(trunk), toon({ color: o.trunk ?? '#6b4a52', rim: 0.1 }));
  const leaves = new THREE.Mesh(mergeGeometries(puffs), toon({ color: o.leaf ?? '#ff9fc4', rim: 0.18 }));
  for (const m of [wood, leaves]) { m.castShadow = true; m.receiveShadow = m === wood; g.add(m); }
  return g;
}
