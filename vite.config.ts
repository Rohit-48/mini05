import { defineConfig } from 'vitest/config';
import { existsSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const root = fileURLToPath(new URL('.', import.meta.url));

// Every folder in games/ with an index.html becomes a page in the build.
const games = readdirSync(`${root}games`).filter((g) => existsSync(`${root}games/${g}/index.html`));

export default defineConfig({
  base: './', // relative paths, so dist/ works on itch.io or any sub-folder
  resolve: { alias: { kaze: `${root}src/index.ts` } },
  build: {
    target: 'es2022',
    chunkSizeWarningLimit: 900,
    rollupOptions: {
      input: Object.fromEntries([['main', `${root}index.html`], ...games.map((g) => [g, `${root}games/${g}/index.html`])]),
    },
  },
  test: { include: ['tests/**/*.test.ts'] },
});
