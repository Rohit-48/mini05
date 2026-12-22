# Peach Day

A cozy browser game. Drive a harvester through an orchard of peaches, cherries, lemons, plums and apples, wait for the fruit to ripen, send the robot's arms to pick it, and fill the wagon before the truck comes.

![Peach Day](itch/screenshot-2-truck.png)

## Play

```bash
npm install
npm run dev
```

Click or tap ripe fruit to pick it. Drive with A and D, or press a tree's button. A truck collects the load every 3 minutes. H hides the on-screen text and F2 shows the frame rate.

## Change it

- `src/game/kinds.ts`: the trees, how long their fruit takes to grow, and what it's worth
- `src/game/main.ts`: the rules, the truck's timing and the on-screen text
- `src/game/machine.ts`, `foliage.ts`, `backdrop.ts`: the robot and people, the plants, the sky and city
- `src/engine/`: the parts of the Kaze engine the game runs on, built with Three.js

## Publish

`npm run build` writes a static site to `dist/`, which works on any web host. For itch.io, zip the contents of `dist/`. The cover and screenshots are in `itch/`.

## Check it

`npm test` runs the logic tests. `npm run test:browser` plays the game with a bot. It needs a browser: run `npx playwright install --with-deps chromium` once, or set `CHROME_PATH`.
