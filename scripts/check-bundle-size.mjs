#!/usr/bin/env node
// Size budget for the production build (run after `vite build`). Fails if the entry chunk or the first-load JS
// (entry + every modulepreload listed in dist/index.html) exceeds its limit, or if msw/mock data reached `dist/`.
// Usage: node scripts/check-bundle-size.mjs [--report]
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { gzipSync } from 'node:zlib';

const DIST = 'dist';
const KB = 1000;
/** Budgets (kB). Measured 2026-12-19: entry 253 raw, first-load 533 raw / 164 gzip (was one 668 raw / 207 gzip chunk; replay decoder lazy). Raise only with a reason. */
const LIMITS = { entryRaw: 270, firstLoadRaw: 550, firstLoadGzip: 170 };

const html = readFileSync(join(DIST, 'index.html'), 'utf8');
const entry = /<script[^>]*type="module"[^>]*src="\/([^"]+)"/.exec(html)?.[1];
if (!entry) {
  console.error('size budget: no module entry script in dist/index.html (run the build first)');
  process.exit(2);
}
const preloads = [...html.matchAll(/<link[^>]*rel="modulepreload"[^>]*href="\/([^"]+)"/g)].map(
  (m) => m[1],
);
const first = [entry, ...preloads];
const size = (f) => {
  const buf = readFileSync(join(DIST, f));
  return { raw: buf.length / KB, gzip: gzipSync(buf).length / KB };
};
const sum = (files) =>
  files
    .map(size)
    .reduce((a, s) => ({ raw: a.raw + s.raw, gzip: a.gzip + s.gzip }), { raw: 0, gzip: 0 });
const fmt = (n) => n.toFixed(1);

const entrySize = size(entry);
const firstLoad = sum(first);
const all = readdirSync(join(DIST, 'assets'))
  .filter((f) => f.endsWith('.js'))
  .map((f) => `assets/${f}`);
const total = sum(all);
console.log(
  `entry      ${entry}: ${fmt(entrySize.raw)} kB raw / ${fmt(entrySize.gzip)} kB gzip (limit ${LIMITS.entryRaw} raw)`,
);
console.log(
  `first load ${first.length} files: ${fmt(firstLoad.raw)} kB raw / ${fmt(firstLoad.gzip)} kB gzip (limit ${LIMITS.firstLoadRaw} raw, ${LIMITS.firstLoadGzip} gzip)`,
);
console.log(
  `all JS     ${all.length} files: ${fmt(total.raw)} kB raw / ${fmt(total.gzip)} kB gzip`,
);

const errors = [];
if (entrySize.raw > LIMITS.entryRaw)
  errors.push(`entry chunk ${fmt(entrySize.raw)} kB > ${LIMITS.entryRaw} kB`);
if (firstLoad.raw > LIMITS.firstLoadRaw)
  errors.push(`first-load JS ${fmt(firstLoad.raw)} kB > ${LIMITS.firstLoadRaw} kB`);
if (firstLoad.gzip > LIMITS.firstLoadGzip)
  errors.push(`first-load JS gzip ${fmt(firstLoad.gzip)} kB > ${LIMITS.firstLoadGzip} kB`);
for (const f of all) {
  const text = readFileSync(join(DIST, f), 'utf8');
  if (/mockServiceWorker|setupWorker\(|\[MSW\]/.test(text)) errors.push(`msw leaked into ${f}`);
}
if (errors.length) {
  console.error(`size budget FAILED:\n- ${errors.join('\n- ')}`);
  process.exit(1);
}
console.log('size budget: OK');
