# Kaze Engine

A small game engine for anime-style games that run in the browser: 3D action, 2D platformers and visual novels. TypeScript, built on Three.js for WebGL.

```bash
npm install
npm run dev
```

Open the address it prints to play the sample:

![Peach Day](itch/screenshot-2-truck.png)

| Game | Shows |
|---|---|
| Peach Day | 3D harvest: drive between five kinds of fruit tree, wait for fruit to ripen, load a truck every 3 minutes |

## Make a game

```bash
npm run new my-game 3d
```

Use `3d`, `2d` or `novel`. It creates `games/my-game/`, which also appears on the start page. Edit `main.ts` and the browser reloads. See [the guide](docs/GUIDE.md).

## Publish

`npm run build` writes a static site to `dist/`. Upload it to any web host. For itch.io, zip the contents of `dist/` and choose "This file will be played in the browser".

## Check it

`npm test` runs the logic tests. `npm run test:browser` plays Peach Day with a bot, checks model loading and the starter templates, and saves pictures in `shots/`. It needs a browser: run `npx playwright install --with-deps chromium` once, or set `CHROME_PATH`.
