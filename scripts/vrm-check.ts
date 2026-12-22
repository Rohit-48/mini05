// Test page: makes a minimal VRM 1.0 avatar and an animated GLB, loads both, and reports what happened.
import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';
import { Game, Scene, THREE, animeLights, loadModel, loadVRM } from 'kaze';

const layout: [string, string | null, number, number, number][] = [
  ['hips', null, 0, 0.9, 0], ['spine', 'hips', 0, 0.12, 0], ['chest', 'spine', 0, 0.15, 0], ['neck', 'chest', 0, 0.2, 0], ['head', 'neck', 0, 0.08, 0],
  ...(['left', 'right'] as const).flatMap((s): [string, string, number, number, number][] => { const k = s === 'left' ? 1 : -1; return [[`${s}UpperArm`, 'chest', k * 0.16, 0.15, 0], [`${s}LowerArm`, `${s}UpperArm`, k * 0.25, 0, 0], [`${s}Hand`, `${s}LowerArm`, k * 0.23, 0, 0], [`${s}UpperLeg`, 'hips', k * 0.09, -0.03, 0], [`${s}LowerLeg`, `${s}UpperLeg`, 0, -0.42, 0], [`${s}Foot`, `${s}LowerLeg`, 0, -0.4, 0]]; }),
];
function body() {
  const root = new THREE.Group(), nodes: Record<string, THREE.Object3D> = {};
  for (const [n, p, x, y, z] of layout) { const o = new THREE.Object3D(); o.name = n; o.position.set(x, y, z); (p ? nodes[p] : root).add(o); nodes[n] = o; o.add(new THREE.Mesh(new THREE.BoxGeometry(0.1, 0.1, 0.1), new THREE.MeshStandardMaterial({ color: '#ff8fb0' }))); }
  return root;
}
const glb = async (o: THREE.Object3D, animations: THREE.AnimationClip[] = []) => (await new GLTFExporter().parseAsync(o, { binary: true, animations })) as ArrayBuffer;
/** Add the VRM block to the JSON chunk of a GLB. */
function addVrm(buf: ArrayBuffer) {
  const v = new DataView(buf), len = v.getUint32(12, true), json = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 20, len))), rest = new Uint8Array(buf, 20 + len);
  const humanBones = Object.fromEntries(layout.map(([n]) => [n, { node: json.nodes.findIndex((x: { name?: string }) => x.name === n) }]));
  json.extensionsUsed = [...(json.extensionsUsed ?? []), 'VRMC_vrm'];
  json.extensions = { VRMC_vrm: { specVersion: '1.0', meta: { name: 'test', authors: ['test'], licenseUrl: 'https://vrm.dev/licenses/1.0/' }, humanoid: { humanBones } } };
  let text = JSON.stringify(json); while (new TextEncoder().encode(text).length % 4) text += ' ';
  const j = new TextEncoder().encode(text), out = new Uint8Array(20 + j.length + rest.length), o = new DataView(out.buffer);
  o.setUint32(0, 0x46546c67, true); o.setUint32(4, 2, true); o.setUint32(8, out.length, true); o.setUint32(12, j.length, true); o.setUint32(16, 0x4e4f534a, true); out.set(j, 20); out.set(rest, 20 + j.length); return out.buffer;
}
const url = (b: ArrayBuffer) => URL.createObjectURL(new Blob([b]));
class Check extends Scene {
  override camera = new THREE.PerspectiveCamera(35, 1, 0.1, 50);
  override start() { this.root.background = new THREE.Color('#8fb4e8'); animeLights(this.root); this.camera.position.set(0, 1.2, 4.5); this.camera.lookAt(0, 0.9, 0); }
}
const out = globalThis as unknown as { result?: object; failure?: string };
try {
  const s = new Check(); await new Game({ name: 'check', mode: '3d' }).run(s);
  const a = await loadVRM(url(addVrm(await glb(body())))); a.object.position.x = -0.6; s.root.add(a.object); a.anim.play('victory'); a.setExpression('happy'); for (let i = 0; i < 60; i++) a.update(1 / 60);
  const y = (n: 'rightHand' | 'head') => a.vrm.humanoid.getRawBoneNode(n)!.getWorldPosition(new THREE.Vector3()).y;
  const m = body(), clip = new THREE.AnimationClip('Wave', 1, [new THREE.NumberKeyframeTrack('hips.position', [0, 1], [0, 0.9, 0, 0, 1.4, 0])].map((t) => new THREE.VectorKeyframeTrack(t.name, [...t.times], [...t.values])));
  const g = await loadModel(url(await glb(m, [clip]))); g.object.position.x = 0.7; s.root.add(g.object); g.play('Wave', { loop: false }); g.update(0.6); let outlined = false; g.object.traverse((o) => { outlined ||= !!o.userData.outline; });
  const hips = g.object.getObjectByName('hips')!.position.y; a.object.updateWorldMatrix(true, true);
  out.result = { hand1: y('rightHand'), head1: y('head'), clip: hips > 1.1 && hips < 1.3, outlined };
} catch (e) { out.failure = String((e as Error).stack ?? e); }
