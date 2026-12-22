// From here on only advance() moves the game, so runs are repeatable and nothing is drawn unless a picture is needed.
const ready = async (page) => { await page.waitForFunction(() => globalThis.kaze?.scene); await page.evaluate(() => { kaze.manual = true; kaze.advance(0.5); }); };

export const runs = {
  /** Waits for fruit to grow, picks at every tree, and lets the truck collect after three minutes. */
  async orchard({ page, base, shot, expect }) {
    await page.goto(`${base}games/orchard/`); await ready(page);
    const early = await page.evaluate(() => { const s = kaze.scene, f = s.fruits.find((f) => f.stage === 'growing'); s.pick(f); kaze.advance(0.1, false); return { stage: f.stage, busy: s.jobs.some((j) => j.fruit) }; });
    expect(early.stage === 'growing' && !early.busy, 'an arm took fruit that had not grown');
    // Real input: click a ripe fruit, then choose a tree from the row of buttons.
    const at = await page.evaluate(() => { const s = kaze.scene; kaze.advance(12, false); kaze.advance(0.1); const f = s.fruits.find((f) => f.stage === 'ripe' && s.inReach(f) && f.spot.x > -3 && f.spot.y < 4), v = f.mesh.position.clone().project(s.camera); return [(v.x * 0.5 + 0.5) * innerWidth, (0.5 - v.y * 0.5) * innerHeight]; });
    await page.mouse.click(...at); expect(await page.evaluate(() => kaze.scene.jobs.some((j) => j.fruit)), 'clicking ripe fruit did nothing');
    await page.getByRole('button', { name: /lemon/i }).click(); const x = await page.evaluate(() => { kaze.advance(9, false); return kaze.scene.rig.position.x; }); expect(Math.abs(x - 21) < 0.1, `the lemon button drove to ${x}`);
    const key = async (k, t) => { await page.keyboard.down(k); await page.evaluate((t) => kaze.advance(t, false), t); await page.keyboard.up(k); }; await key('KeyD', 1); expect(await page.evaluate((x) => kaze.scene.rig.position.x > x + 2, x), 'D did not drive right');
    // Visit every tree until the truck arrives.
    const before = await page.evaluate(() => { const s = kaze.scene; let t = 0; while (s.phase !== 'loading' && t < 200) { if (Math.floor(t / 14) !== Math.floor((t - 0.2) / 14) || !t) s.dest = (Math.floor(t / 14) % 5) * 10.5; const f = Math.abs(s.speed) < 0.1 && s.fruits.find((f) => f.stage === 'ripe' && s.inReach(f)); if (f && s.jobs.some((j) => !j.fruit)) s.pick(f); kaze.advance(0.2, false); t += 0.2; } s.camX = s.rig.position.x; kaze.advance(0.8); return { clock: s.time, full: s.crates.length + s.aboard.length, kinds: new Set([...s.crates, ...s.aboard].map((c) => c.kind)).size, x: s.rig.position.x }; });
    await shot('1-truck'); expect(before.clock > 178 && before.clock < 184, `the truck came after ${before.clock} s`); expect(before.kinds === 5, `only ${before.kinds} kinds of fruit in the wagon`); expect(before.full <= 72, `the wagon held ${before.full}`);
    await key('KeyA', 0.5); expect(await page.evaluate((x) => Math.abs(kaze.scene.rig.position.x - x) < 0.05, before.x), 'the wagon moved while loading');
    const after = await page.evaluate(() => { const s = kaze.scene; for (let i = 0; i < 200 && s.phase !== 'away'; i++) kaze.advance(0.1, false); return { phase: s.phase, wagon: s.crates.length, coins: s.coins, shipped: s.shipped, eta: s.eta }; });
    expect(after.phase === 'away' && after.wagon < 4 && after.shipped >= before.full && after.coins > after.shipped, `collection went wrong: ${JSON.stringify(after)}`);
    const second = await page.evaluate(() => { const s = kaze.scene, t = s.time, e = s.eta; while (s.phase !== 'loading' && s.time - t < 200) kaze.advance(0.2, false); return s.time - t - e; }); expect(Math.abs(second) < 1, 'the second truck was not on time');
    await page.reload(); await ready(page); expect(await page.evaluate((c) => kaze.scene.coins >= c, after.coins), 'coins were not kept after reloading');
    return `truck on time at ${before.clock.toFixed(0)} s, took ${after.shipped} fruit of 5 kinds for ${after.coins} coins`;
  },
  /** Builds a tiny VRM and GLB in memory, then loads them through the engine. */
  async vrm({ page, base, shot, expect }) {
    await page.goto(`${base}scripts/vrm-check.html`); await page.waitForFunction(() => globalThis.result || globalThis.failure); const r = await page.evaluate(() => ({ result: globalThis.result, failure: globalThis.failure }));
    await page.waitForTimeout(500); await shot('1'); expect(!r.failure, r.failure); expect(r.result.hand1 > r.result.head1, `raised hand should be above the head: ${JSON.stringify(r.result)}`); expect(r.result.clip, 'the GLB clip did not move the model'); expect(r.result.outlined, 'the GLB got no outlines'); return 'avatar plays engine motions; GLB clip plays';
  },
  async templates({ page, base, shot, expect }) {
    const { readdirSync, readFileSync } = await import('node:fs'), dir = new URL('../templates/', import.meta.url);
    for (const kind of readdirSync(dir)) {
      await page.route('**/__template', (r) => r.fulfill({ contentType: 'text/html', body: `<!doctype html><meta charset="utf-8"><link rel="icon" href="data:,"><body><script type="module" src="/templates/${kind}/main.ts"></script>` }));
      expect(readFileSync(new URL(`${kind}/main.ts`, dir), 'utf8').includes('__ID__'), `${kind} has no __ID__`);
      await page.goto(`${base}__template`); await ready(page); await page.evaluate(() => { kaze.input.virtual('right', true); kaze.input.virtual('jump', true); kaze.advance(0.4); }); await page.waitForTimeout(600); await shot(kind); await page.unroute('**/__template');
    }
    return '3d, 2d and novel start';
  },
};
