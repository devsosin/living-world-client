import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { fileURLToPath } from 'node:url';
import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vitest/config';

/** `.test.ts` files that need a DOM; every other `.test.ts` runs in node. */
const DOM_TS_TESTS = [
  'src/state/dismissedOutcome.test.ts',
  'src/ui/features/battle/canvas/CrowdPainter.range.test.ts',
  // relative `/api` fetches need a document base URL
  'src/infrastructure/http/aiContract.test.ts',
  'src/infrastructure/http/api.test.ts',
  'src/infrastructure/http/account.test.ts',
  'src/infrastructure/http/pathContract.test.ts',
  'src/test/battleFlow.test.ts',
  'src/test/serverStatsContract.test.ts',
];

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
  build: {
    rollupOptions: {
      output: {
        // Libraries change rarely: separate long-cached chunks so an app-only deploy re-downloads only the app chunk.
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (
            /node_modules\/(\.pnpm\/[^/]+\/node_modules\/)?(react|react-dom|scheduler)\//.test(id)
          )
            return 'vendor-react';
          if (/node_modules\/(\.pnpm\/[^/]+\/node_modules\/)?(@tanstack|zustand)\//.test(id))
            return 'vendor-state';
          return undefined;
        },
      },
    },
  },
  server: {
    // Same-origin dev proxy so cookies work against the Rust server.
    proxy: { '/api': { target, ws: true } },
  },
  test: {
    globals: true,
    // Same reason as asyncUtilTimeout in src/test/setup.ts: generous ceiling for a loaded host, no cost when idle.
    testTimeout: 15_000,
    hookTimeout: 15_000,
    exclude: ['tests/e2e/**', 'node_modules/**', '.worktrees/**'],
    // jsdom costs seconds per file; only files that touch the DOM pay for it (*.test.tsx + DOM_TS_TESTS).
    projects: [
      {
        extends: true,
        test: {
          name: 'node',
          environment: 'node',
          setupFiles: ['./src/test/setup.ts'],
          include: ['src/**/*.test.ts', 'scripts/**/*.test.mjs'],
          exclude: DOM_TS_TESTS,
        },
      },
      {
        extends: true,
        test: {
          name: 'dom',
          environment: 'jsdom',
          setupFiles: ['./src/test/setup.ts'],
          include: ['src/**/*.test.tsx', ...DOM_TS_TESTS],
        },
      },
    ],
  },
});
