import type { Scene } from '../core/scene';
import { h } from '../core/ui';
import { drawPortrait, type PortraitSpec } from '../novel/portrait';
import type { Expression } from '../character/face';

/** The diagonal character close-up that announces a special move. Freezes the action while it plays. */
export function cutIn(scene: Scene, text: string, who: PortraitSpec, o: { seconds?: number; color?: string; expression?: Expression } = {}) {
  const t = o.seconds ?? 0.9, el = h('div', 'kz-cutin', '', scene.ui);
  el.style.setProperty('--t', `${t}s`); if (o.color) el.style.setProperty('--cut', o.color);
  el.append(drawPortrait(who, o.expression ?? 'angry')); h('span', '', text, el);
  scene.game.hitStop(t);
  setTimeout(() => el.remove(), t * 1000);
}
