import * as THREE from 'three';
import { GLTFLoader } from 'three/examples/jsm/loaders/GLTFLoader.js';
import { clone } from 'three/examples/jsm/utils/SkeletonUtils.js';
import type { VRM } from '@pixiv/three-vrm';
import { addOutlines, setFlash, toonify } from '../render/toon';
import type { Actor3D } from './character';
import type { Expression } from './face';
import { PoseAnimator, type JointName } from './pose';

/** An imported .glb / .gltf model with its own animation clips. */
export class Model {
  readonly mixer: THREE.AnimationMixer;
  private current: THREE.AnimationAction | null = null;
  constructor(readonly object: THREE.Object3D, readonly clips: THREE.AnimationClip[]) { this.mixer = new THREE.AnimationMixer(object); }
  /** Crossfade to a clip. Clip names come from the modelling tool; see `model.clips`. */
  play(name: string, o: { fade?: number; loop?: boolean; speed?: number; restart?: boolean } = {}) {
    const clip = THREE.AnimationClip.findByName(this.clips, name);
    if (!clip) throw new Error(`No clip "${name}". Available: ${this.clips.map((c) => c.name).join(', ') || 'none'}`);
    const a = this.mixer.clipAction(clip);
    if (a === this.current && !o.restart) return a;
    a.reset(); a.setLoop(o.loop === false ? THREE.LoopOnce : THREE.LoopRepeat, Infinity); a.clampWhenFinished = true; a.timeScale = o.speed ?? 1;
    if (this.current && this.current !== a) a.crossFadeFrom(this.current, o.fade ?? 0.18, false);
    a.play(); this.current = a;
    return a;
  }
  update(dt: number) { this.mixer.update(dt); }
}

const files = new Map<string, Promise<{ scene: THREE.Group; animations: THREE.AnimationClip[] }>>();
/** Load a .glb / .gltf file. By default it gets toon shading and ink outlines. */
export async function loadModel(url: string, o: { toon?: boolean; outline?: number } = {}): Promise<Model> {
  let p = files.get(url);
  if (!p) { p = new GLTFLoader().loadAsync(url); p.catch(() => files.delete(url)); files.set(url, p); }
  const g = await p, object = clone(g.scene);
  if (o.toon !== false) toonify(object);
  if (o.outline !== 0) addOutlines(object, o.outline ?? 0.01);
  return new Model(object, g.animations);
}

const bones: Record<JointName, string> = {
  hips: 'hips', spine: 'spine', chest: 'chest', head: 'head', armL: 'leftUpperArm', armR: 'rightUpperArm', elbowL: 'leftLowerArm', elbowR: 'rightLowerArm',
  handR: 'rightHand', legL: 'leftUpperLeg', legR: 'rightUpperLeg', kneeL: 'leftLowerLeg', kneeR: 'rightLowerLeg',
};
const moods: Partial<Record<Expression, string>> = { smile: 'happy', happy: 'happy', angry: 'angry', sad: 'sad', surprised: 'surprised', shy: 'relaxed', closed: 'blink' };

/** A VRM avatar (VRoid Studio and similar) that plays the same motions as AnimeCharacter. */
export class VrmCharacter implements Actor3D {
  readonly object = new THREE.Group();
  readonly anim: PoseAnimator;
  private blink = 2; private hand: THREE.Object3D | null;
  constructor(readonly vrm: VRM) {
    this.object.add(vrm.scene);
    const joints: Partial<Record<JointName, THREE.Object3D>> = {};
    for (const k in bones) {
      // The hand keeps its rest rotation unless a weapon is attached to it.
      if (k === 'handR') continue;
      const n = vrm.humanoid.getNormalizedBoneNode(bones[k as JointName] as 'hips');
      if (n) joints[k as JointName] = n;
    }
    this.hand = vrm.humanoid.getRawBoneNode('rightHand');
    this.anim = new PoseAnimator({ joints, hipsHeight: joints.hips?.position.y ?? 0.9, flipped: vrm.meta?.metaVersion === '0' });
    vrm.scene.traverse((o) => { o.frustumCulled = false; if ((o as THREE.Mesh).isMesh) o.castShadow = true; });
  }
  /** Put an object in the right hand. */
  hold(o: THREE.Object3D) { this.hand?.add(o); }
  setExpression(e: Expression) {
    const m = this.vrm.expressionManager;
    if (!m) return;
    for (const n of new Set(Object.values(moods))) m.setValue(n, 0);
    if (moods[e]) m.setValue(moods[e]!, 1);
  }
  flash(a: number, c?: THREE.ColorRepresentation) { setFlash(this.object, a, c); }
  tip() { return (this.hand ?? this.object).getWorldPosition(new THREE.Vector3()); }
  update(dt: number) {
    this.anim.update(dt);
    this.blink -= dt; if (this.blink < 0) this.blink = 2 + Math.random() * 3;
    this.vrm.expressionManager?.setValue('blink', this.blink < 0.12 ? 1 : 0);
    this.vrm.update(dt);
  }
}
/** Load a .vrm avatar. The VRM library is only downloaded when this is called. */
export async function loadVRM(url: string): Promise<VrmCharacter> {
  const { VRMLoaderPlugin, VRMUtils } = await import('@pixiv/three-vrm');
  const loader = new GLTFLoader();
  loader.register((parser) => new VRMLoaderPlugin(parser));
  const vrm = (await loader.loadAsync(url)).userData.vrm as VRM | undefined;
  if (!vrm) throw new Error(`"${url}" is not a VRM file. Use loadModel() for ordinary .glb files.`);
  VRMUtils.rotateVRM0(vrm);
  return new VrmCharacter(vrm);
}
