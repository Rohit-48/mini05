import { AnimeCharacter, Component, Entity, FollowCamera, Game, Scene, THREE, addOutlines, animeLights, createGrass, createSky, createTree, dampAngle, toon } from 'kaze';

class Hero extends Component {
  model = new AnimeCharacter({ hair: { color: '#ff9f6b', style: 'twintails' }, eyes: '#3fae7a', outfit: { style: 'skirt', top: '#f6f3ff', bottom: '#3b4a8a', trim: '#ff5d8f' }, weapon: { kind: 'katana' } });
  yaw = 0; private swing = 0;
  override start() {
    this.entity.object.add(this.model.object);
    this.entity.setBody({ w: 0.6, h: 1.6, d: 0.6, layer: 2, mask: 1 }, 'feet');
  }
  override update(dt: number) {
    const body = this.entity.body!, { input, audio } = this.game, dir = (this.scene as Main).cam.toWorld(input.move());
    const moving = Math.hypot(dir.x, dir.z) > 0.1;
    this.swing -= dt;
    if (this.swing <= 0 && input.buffered('attack')) {
      this.swing = 0.4; this.model.anim.play('slash1', true); audio.play('slash');
      this.scene.fx.slash(this.entity.pos, this.yaw, { flip: true, roll: 0.25 });
    }
    body.vel.x = dir.x * 6; body.vel.z = dir.z * 6;
    if (moving) this.yaw = dampAngle(this.yaw, Math.atan2(dir.x, dir.z), 14, dt);
    if (body.grounded && input.buffered('jump')) { body.vel.y = 11; audio.play('jump'); }
    this.model.anim.speed = moving ? 6 : 0;
    if (this.swing <= 0) this.model.anim.play(!body.grounded ? (body.vel.y > 0 ? 'jump' : 'fall') : moving ? 'run' : 'idle');
  }
  override render(dt: number) { this.model.object.rotation.y = this.yaw; this.model.update(dt); }
}

class Main extends Scene {
  override camera = new THREE.PerspectiveCamera(50, 1, 0.1, 400);
  cam!: FollowCamera; private hero!: Entity; private sky = createSky(); private grass = createGrass({ radius: 26, count: 9000 }); private lights!: ReturnType<typeof animeLights>;
  override start() {
    this.root.fog = new THREE.Fog('#dff3ff', 30, 110);
    this.lights = animeLights(this.root);
    this.root.add(this.sky.mesh, this.grass.mesh);
    const ground = new THREE.Mesh(new THREE.CircleGeometry(90, 48).rotateX(-Math.PI / 2), toon({ color: '#5fae72', rim: 0 })); ground.receiveShadow = true; this.root.add(ground);
    this.physics.add({ type: 'static', y: -0.5, w: 200, h: 1, d: 200 });
    for (let i = 0; i < 9; i++) {
      const tree = createTree({ seed: i + 1, height: 5 + (i % 3), leaf: '#ff9fc4' }); tree.position.set(Math.sin(i * 0.7) * (9 + i), 0, Math.cos(i * 0.7) * (9 + i)); addOutlines(tree, 0.02); this.root.add(tree);
      this.physics.add({ type: 'static', x: tree.position.x, y: 2, z: tree.position.z, w: 0.6, h: 4, d: 0.6 });
    }
    this.cam = new FollowCamera(this, this.camera);
    this.hero = this.spawn(new Entity(), 0, 0, 0); this.hero.add(new Hero());
    this.game.el.addEventListener('pointerdown', () => this.game.input.lockPointer());
  }
  override update() { this.cam.update(this.game.input.look); }
  override render(dt: number) {
    const p = this.hero.object.position;
    this.sky.time.value += dt; this.grass.time.value += dt; this.grass.pusher.value.copy(p); this.lights.follow(p); this.cam.render(p, dt);
  }
}
void new Game({ name: '__ID__', mode: '3d', touch: { buttons: [{ action: 'attack', label: 'Slash' }, { action: 'jump', label: 'Jump' }] } }).run(new Main());
