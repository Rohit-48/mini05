# Kaze guide

Import everything from `'kaze'`, including `THREE`. Each folder in `games/` with an `index.html` is one game.

## The basics

```ts
import { Game, Scene, Entity, Component } from 'kaze';

class Coin extends Component {
  override update(dt: number) { this.entity.object.rotation.y += dt * 3; }
}
class Level extends Scene {
  override start() { this.spawn(new Entity(someMesh, 'coin'), 0, 1, 0).add(new Coin()); }
  override update(dt: number) { if (this.game.input.pressed('jump')) this.game.audio.play('jump'); }
}
void new Game({ name: 'my-game', mode: '3d' }).run(new Level());
```

- `update(dt)` runs 60 times a second and is for game logic and input. `render(dt)` runs once per drawn frame and is for cameras and animation.
- `scene.spawn(entity, x, y, z)`, `entity.destroy()`, `scene.tagged('coin')`, `scene.nearest('foe', position)`.
- `game.go(new OtherScene())` fades to another scene and frees the old one.
- `scene.tweens`: `to(obj, { x: 3 }, 0.5)`, `after(1, fn)`, `every(2, fn)`, `await wait(1)`. They follow slow motion and pause.
- `game.hitStop(0.06)`, `game.slowMo(0.3, 1)`, `game.paused = true` (then only `pausedUpdate` runs).
- `scene.ui` is an HTML layer for the HUD. `Menu` and `Bar` are ready made.
- Press **F2** in any game for frame rate, counts and collision boxes.

## Input

`input.held('left')`, `pressed`, `released`, `move()` for a direction, `buffered('jump', 0.12)` for forgiving timing. The defaults cover keyboard, mouse and gamepad. Add your own with `new Game({ actions: { grab: ['KeyE', 'Pad4'] } })`. `touch: { buttons: [...] }` adds an on-screen stick and buttons on phones.

## Physics

```ts
entity.setBody({ w: 0.6, h: 1.6, d: 0.6 }, 'feet');             // falls and collides
scene.physics.add({ type: 'static', y: -0.5, w: 50, h: 1, d: 50 }); // floor
entity.body.vel.x = 5;  entity.body.grounded;  entity.body.onOverlap = (other) => {};
```

Boxes only, in 2D (leave `z` at 0) or 3D: gravity, one-way and moving platforms, sensors, layers, ray casts. There is no rotation, joints or stacking.

## Characters

```ts
const hero = new AnimeCharacter({
  hair: { color: '#ff9f6b', style: 'twintails' }, eyes: '#3fae7a',   // short, long, ponytail, twintails
  outfit: { style: 'coat', top: '#34407c', trim: '#ffd36b' },        // coat, skirt, trousers
  weapon: { kind: 'katana' }, scarf: '#e6365c', horns: '#fff0c8', foxEars: '#ff9440',
});
hero.anim.play('slash1', true);  hero.setExpression('angry');  hero.update(dt); // from render()
```

Motions: idle, ready, run, jump, fall, dash, slash1, slash2, slash3, spin, cast, windup, hurt, down, victory. Add your own to `hero.anim.motions`:

```ts
hero.anim.motions.wave = { snap: 12, loop: true, keys: [[0, { armR: [2.6, 0, 0.3] }], [0.3, { armR: [2.6, 0, 0.8] }], [0.6, { armR: [2.6, 0, 0.3] }]] };
```

**Your own models.** Put files in `public/`.

- `await loadVRM('hero.vrm')`: an avatar from VRoid Studio. It plays the same motions and expressions as the built-in characters.
- `await loadModel('robot.glb')`: any glTF model, given toon shading and outlines. Play its clips with `model.play('Walk')`.

Load them in `async load()`. For other meshes use `toon({ color })` and `addOutlines(mesh)`.

## Effects

- `scene.fx`: `burst`, `slash`, `ring`, `text`, `emit`. Particle shapes: dot, star, petal, square, streak, ring.
- `game.post`: `impactFrame()`, `speedLines = 1`, `flash()`, `aberrate()`. They soften when the player's system asks for reduced motion.
- `cutIn(scene, 'MOONFALL', portrait)`: the diagonal close-up before a special move.
- `FollowCamera` (3D) and `Camera2D`: `shake(0.5)`; the 3D one also has `punch()` and `lockTarget`.
- Scenery: `createSky`, `createGrass`, `createTree`, `animeLights`.

## Combat

`Health` holds hit points (`onHit`, `onDeath`, `onIncoming` to block or dodge). `ComboRunner` steps through a list of moves. `strike()` hits everything in a cone. `StateMachine` suits enemies. `templates/3d/main.ts` is a small working example to start from.

## 2D

Levels are drawn with letters. Letters without a tile become spawn points:

```ts
const map = new Tilemap(['  P   o ', '####  ##'], { '#': { frame: 0, solid: true } });
map.build(this, tileTexture, 1);
const { x, y } = map.spawns.P[0];
```

`PlatformerController` has late-jump forgiveness, variable jump height, air jump and dash. `pixelTexture` makes sprites from text; `assets.texture('hero.png', true)` loads pixel art files. `SpriteAnimator` plays frames.

## Visual novels

```
label start
bg classroom-day
music calm
weather rain
show hana smile right
hana: You came.
hana (happy): I wasn't sure you would, {name}.
> Text after a > is narration.
choice
  Of course I did. -> glad
  Tell her a secret. -> secret if trust >= 2

label glad
set trust += 1
if trust > 3 and met -> best
jump start
```

Other commands: `hide hana`, `hide all`, `sfx chime`, `wait 1`, `event name args` (calls `onEvent`; `shake` and `flash` are built in), `end`.

- Places: far left, left, center, right, far right, written `farleft` and `farright`. Moods: neutral, smile, happy, angry, sad, surprised, shy, closed.
- Backdrops: classroom, rooftop, street or sky, plus `-day`, `-sunset` or `-night`. Weather: rain, snow, petals, none.
- For your own art, give a cast member `image: (mood) => 'hana-' + mood + '.png'`, and pass `backdrop: (name) => element` to `NovelView`.
- Mistakes in a story are reported with their line number.
- `overlay: true` shows only the dialogue box, for talking over a 3D scene.

## Sound and saves

`audio.play('hit')` uses built-in synthesised sounds; `audio.play('boom.ogg')` plays a file. `audio.music({ bpm, chords, drums })` generates music, or pass a file name. Browsers stay silent until the first click or key.

`game.save.set('slot1', data)`, `game.save.get('slot1')`. Saves live in the player's browser.

## Limits

There is no visual editor, online multiplayer or phone app export. It suits small and medium games: dozens of characters on screen rather than hundreds.
