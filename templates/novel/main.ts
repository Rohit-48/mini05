import { Game, NovelView, Scene } from 'kaze';
import script from './story.txt?raw';

class Story extends Scene {
  private view!: NovelView;
  override start() {
    this.view = new NovelView(this, {
      script,
      cast: { yuki: { name: 'Yuki', color: '#5b7de0', look: { hair: '#c9d6ff', eyes: '#5b7de0', style: 'bob', outfit: 'sailor', top: '#ffffff', accent: '#3a4f9a' } } },
      music: { calm: { bpm: 84, chords: [[0, 4, 7, 11], [-3, 0, 4, 7], [-7, -3, 0, 4], [-5, -1, 2, 5]] } },
      onEnd: () => void this.game.go(new Story()),
    });
    this.view.start();
  }
  override update(dt: number) { this.view.update(dt); }
}
void new Game({ name: '__ID__', mode: 'none' }).run(new Story());
