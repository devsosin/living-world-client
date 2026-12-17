import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vitest/config';

const target = process.env.API_PROXY_TARGET ?? 'http://localhost:8080';

/** Serves msw's service worker script for `pnpm dev:mock` only (`apply: 'serve'`): nothing is copied into `public/` or `dist/`. */
const mockServiceWorker = (): Plugin => ({
  name: 'living-world:mock-service-worker',
  apply: 'serve',
  configureServer(server) {
    if (server.config.mode !== 'mock') return;
    const file = createRequire(import.meta.url).resolve('msw/mockServiceWorker.js');
    server.middlewares.use('/mockServiceWorker.js', (_req, res) => {
      res.setHeader('Content-Type', 'text/javascript');
      res.end(readFileSync(file));
    });
  },
});

export default defineConfig({
  plugins: [react(), tailwindcss(), mockServiceWorker()],
  resolve: {
    alias: { '@': fileURLToPath(new URL('./src', import.meta.url)) },
  },
  server: {
    // Same-origin dev proxy so cookies work against the Rust server.
    proxy: { '/api': { target, ws: true } },
  },
  test: {
    environment: 'jsdom',
    globals: true,
    setupFiles: ['./src/test/setup.ts'],
    include: ['src/**/*.test.{ts,tsx}', 'scripts/**/*.test.mjs'],
    exclude: ['tests/e2e/**', 'node_modules/**', '.worktrees/**'],
  },
});
