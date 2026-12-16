#!/usr/bin/env node
/* global window */
// Battle render benchmark: Playwright drives /bench.html (dev server) and prints fps statistics.
//   node scripts/bench/battle-bench.mjs [--sizes 12v20,200v200,1000v1000] [--profiles desktop,mobile]
//        [--mode frame|delta] [--seconds 15] [--url http://localhost:4174] [--out bench.json]
// Starts `pnpm dev` itself unless --url is given. Mobile = Pixel 7 viewport + 4x CPU throttling.
import { spawn } from 'node:child_process';
import { writeFileSync } from 'node:fs';
import { chromium, devices } from '@playwright/test';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const sizes = arg('sizes', '12v20,200v200,1000v1000').split(',');
const profiles = arg('profiles', 'desktop,mobile').split(',');
const mode = arg('mode', 'frame');
const seconds = Number(arg('seconds', '15'));
const out = arg('out', '');
let url = arg('url', '');

let server = null;
if (!url) {
  const port = 4174;
  server = spawn('pnpm', ['dev', '--port', String(port), '--strictPort'], { stdio: 'ignore' });
  url = `http://localhost:${port}`;
  for (let i = 0; i < 60; i++) {
    try {
      if ((await fetch(url)).ok) break;
    } catch {
      /* not up yet */
    }
    await new Promise((r) => setTimeout(r, 500));
  }
}

const PROFILES = {
  desktop: { context: { viewport: { width: 1280, height: 800 } }, cpu: 1 },
  mobile: { context: { ...devices['Pixel 7'], viewport: { width: 412, height: 915 } }, cpu: 4 },
};

const results = [];
const browser = await chromium.launch({ args: ['--enable-precise-memory-info'] });
try {
  for (const profile of profiles) {
    for (const size of sizes) {
      const p = PROFILES[profile];
      const context = await browser.newContext({ ...p.context, locale: 'ko-KR' });
      const page = await context.newPage();
      const cdp = await context.newCDPSession(page);
      await cdp.send('Emulation.setCPUThrottlingRate', { rate: p.cpu });
      await page.goto(`${url}/bench.html?size=${size}&mode=${mode}`);
      await page.waitForFunction(() => window.__bench?.ready);
      await page.waitForTimeout(4000); // assets, first frames, JIT warm-up
      const r = await page.evaluate((ms) => window.__bench.run(ms), seconds * 1000);
      const row = { profile, size, mode, ...r };
      results.push(row);
      console.log(JSON.stringify(row));
      if (arg('shots', '')) {
        await page.screenshot({ path: `${arg('shots', '')}/${profile}-${size}-${mode}.png` });
      }
      await context.close();
    }
  }
} finally {
  await browser.close();
  server?.kill();
}
if (out) writeFileSync(out, JSON.stringify(results, null, 2));
