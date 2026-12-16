#!/usr/bin/env node
// CPU profile of the battle bench page: top self-time functions. Usage:
//   node scripts/bench/profile-battle.mjs --url http://localhost:5173 [--size 1000v1000] [--cpu 4] [--seconds 6]
import { chromium } from '@playwright/test';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const url = arg('url', 'http://localhost:5173');
const size = arg('size', '1000v1000');
const cpu = Number(arg('cpu', '4'));
const seconds = Number(arg('seconds', '6'));
const browser = await chromium.launch({
  args: ['--disable-gpu-vsync', '--disable-frame-rate-limit'],
});
const context = await browser.newContext({
  viewport: arg('vp', '1280x800')
    .split('x')
    .reduce((w, h) => ({ width: +w, height: +h })),
});
const page = await context.newPage();
const cdp = await context.newCDPSession(page);
await cdp.send('Emulation.setCPUThrottlingRate', { rate: cpu });
await page.goto(`${url}/bench.html?size=${size}`);
await page.waitForTimeout(4000);
await cdp.send('Profiler.enable');
await cdp.send('Profiler.start');
await page.waitForTimeout(seconds * 1000);
const { profile } = await cdp.send('Profiler.stop');
const self = new Map();
const dt = profile.timeDeltas;
const byId = new Map(profile.nodes.map((n) => [n.id, n]));
profile.samples.forEach((id, i) => {
  const f = byId.get(id).callFrame;
  const key = `${f.functionName || '(anon)'} ${f.url.split('/').slice(-2).join('/')}:${f.lineNumber}`;
  self.set(key, (self.get(key) ?? 0) + (dt[i] ?? 0));
});
const total = [...self.values()].reduce((a, b) => a + b, 0);
for (const [k, v] of [...self.entries()].sort((a, b) => b[1] - a[1]).slice(0, 25))
  console.log(
    `${((v / total) * 100).toFixed(1).padStart(5)}%  ${(v / 1000).toFixed(0).padStart(6)}ms  ${k}`,
  );
await browser.close();
