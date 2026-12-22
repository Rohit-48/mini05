import { defineConfig } from 'vitest/config';
import { fileURLToPath } from 'node:url';

export default defineConfig({
  base: './', // relative paths, so dist/ works on itch.io or in any sub-folder
  resolve: { alias: { kaze: fileURLToPath(new URL('./src/engine/index.ts', import.meta.url)) } },
  build: { target: 'es2022', chunkSizeWarningLimit: 900 },
  test: { include: ['tests/**/*.test.ts'] },
});
