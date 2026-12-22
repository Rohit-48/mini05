// Plays the sample games in a real browser: npm run test:browser [-- orchard vrm templates]
// Uses CHROME_PATH if set, otherwise Playwright's own Chromium (npx playwright install chromium).
import { mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { chromium } from 'playwright';
import { createServer } from 'vite';
import { runs } from './smoke-runs.mjs';

const root = fileURLToPath(new URL('..', import.meta.url)), shots = `${root}shots`; mkdirSync(shots, { recursive: true });
const server = await createServer({ root, logLevel: 'error', server: { port: 0, hmr: false } }); await server.listen();
const base = `http://localhost:${server.httpServer.address().port}/`;
const browser = await chromium.launch({ executablePath: process.env.CHROME_PATH || undefined, args: ['--use-gl=angle', '--use-angle=swiftshader', '--enable-unsafe-swiftshader'] });
const want = process.argv.slice(2), list = Object.entries(runs).filter(([n]) => !want.length || want.includes(n));
const results = await Promise.all(list.map(async ([name, run]) => {
  const page = await browser.newPage({ viewport: { width: 960, height: 540 } }), problems = [], t = Date.now();
  page.setDefaultTimeout(90000);
  page.on('pageerror', (e) => problems.push(e.message)); page.on('console', (m) => { if (m.type() === 'error' || (m.type() === 'warning' && !/GPU stall|swiftshader/i.test(m.text()))) problems.push(m.text().slice(0, 400)); });
  let note = '';
  try { note = await run({ page, base, shot: (n) => page.screenshot({ path: `${shots}/${name}-${n}.png` }), expect: (ok, why) => { if (!ok) throw new Error(why); } }); } catch (e) { problems.push(e.message); await page.screenshot({ path: `${shots}/${name}-failed.png` }).catch(() => {}); }
  await page.close();
  console.log(`${problems.length ? 'FAIL' : 'ok  '} ${name} (${((Date.now() - t) / 1000).toFixed(0)} s) ${note ?? ''}${problems.map((p) => `\n     ${p}`).join('')}`);
  return !problems.length;
}));
await browser.close(); await server.close(); process.exit(results.every(Boolean) ? 0 : 1);
