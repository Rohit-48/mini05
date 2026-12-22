import { Camera2D, Entity, Game, PlatformerController, Scene, THREE, Tilemap, createSprite, pixelTexture } from 'kaze';

const hero = pixelTexture([['..rrrr..', '.rrrrrr.', '.rsksks.', '.rssssr.', '..bbbb..', '.sbbbbs.', '..bbbb..', '..k..k..']], { r: '#e8476f', s: '#ffd9bd', k: '#2b1b33', b: '#3f74c9' });
const tiles = pixelTexture([['gggggggg', 'GgGGgGGg', 'dddddddd', 'dDdddddd', 'dddddDdd', 'dddddddd', 'ddDddddd', 'dddddddd'], ['pppppppp', 'PPPPPPPP', '........', '........', '........', '........', '........', '........']], { g: '#7be08a', G: '#48b074', d: '#8a5f7a', D: '#744c68', p: '#ffd195', P: '#c08a50' });
const level = [
  '                                        ',
  '                                        ',
  '                    ====                ',
  '             ====           ###         ',
  '  P    ==                  ####         ',
  '            ###          ######    ##   ',
  '##########  ####  #####################',
  '##########  ####  #####################'];

class Main extends Scene {
  private cam!: Camera2D; private hero!: Entity; private control!: PlatformerController; private start_ = { x: 0, y: 0 };
  override start() {
    this.root.background = new THREE.Color('#8fd3ff');
    this.cam = new Camera2D(this, 9);
    const map = new Tilemap(level, { '#': { frame: 0, solid: true }, '=': { frame: 1, oneWay: true } });
    map.build(this, tiles, 2); this.cam.bounds = [0, 0, map.width, map.height + 3];
    this.start_ = map.spawns.P[0];
    this.hero = this.spawn(new Entity(createSprite(hero)), this.start_.x, this.start_.y);
    this.hero.setBody({ w: 0.7, h: 1 }); this.control = this.hero.add(new PlatformerController());
    this.control.onJump = () => this.game.audio.play('jump');
  }
  override update() { if (this.hero.body!.pos.y < -2) this.hero.body!.teleport(this.start_.x, this.start_.y); }
  override render(dt: number) { this.hero.object.scale.x = this.control.facing; this.cam.render(this.hero.object.position, this.control.facing, dt); }
}
void new Game({ name: '__ID__', mode: '2d', post: { bloom: 0 }, touch: { buttons: [{ action: 'jump', label: 'Jump' }, { action: 'dash', label: 'Dash' }] } }).run(new Main());
