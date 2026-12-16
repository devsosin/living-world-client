#!/usr/bin/env node
/* global window, document, requestAnimationFrame */
// Long-run battle check: feeds the live battle screen (bench.html, 5 ticks/s) for a while and prints, per
// window, the fps, the slowest frames, the DOM node count and the JS heap, so growth over ticks shows.
//   node scripts/bench/battle-long.mjs [--period 210 (ms between frames)] --size 12v20 --profile mobile --seconds 120 --window 10 --url http://localhost:4174
// Without --url it builds bench.html and serves it with `vite preview` (same as battle-bench.mjs).
import { execFileSync, spawn } from 'node:child_process';
import { chromium, devices } from '@playwright/test';

const arg = (name, fallback) => {
  const i = process.argv.indexOf(`--${name}`);
  return i > 0 ? process.argv[i + 1] : fallback;
};
const size = arg('size', '12v20');
const profile = arg('profile', 'mobile');
const seconds = Number(arg('seconds', '120'));
const windowS = Number(arg('window', '10'));
let url = arg('url', '');

let server = null;
if (!url) {
  const port = 4175;
  execFileSync('pnpm', ['exec', 'vite', 'build', '--config', 'vite.bench.config.ts'], {
    stdio: 'ignore',
  });
  server = spawn(
    'pnpm',
    ['exec', 'vite', 'preview', '--config', 'vite.bench.config.ts', '--port', String(port), '--strictPort'],
    { stdio: 'ignore' },
  );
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
const p = PROFILES[profile];
const browser = await chromium.launch({
  args: [...(process.argv.includes('--a11y') ? ['--force-renderer-accessibility'] : []), '--enable-precise-memory-info', '--disable-gpu-vsync', '--disable-frame-rate-limit'],
});
try {
  const context = await browser.newContext({ ...p.context, locale: 'ko-KR' });
  const page = await context.newPage();
  const cdp = await context.newCDPSession(page);
  await cdp.send('Emulation.setCPUThrottlingRate', { rate: p.cpu });
  await page.goto(`${url}/bench.html?size=${size}&mode=frame&period=${arg('period', '200')}`);
  await page.waitForFunction(() => window.__bench?.ready);
  await page.evaluate(() => {
    const w = (window.__long = { times: [], last: performance.now() });
    const loop = (t) => {
      w.times.push(t - w.last);
      w.last = t;
      requestAnimationFrame(loop);
    };
    requestAnimationFrame(loop);
  });
  await cdp.send('Performance.enable');
  const metric = async (name) => (await cdp.send('Performance.getMetrics')).metrics.find((m) => m.name === name)?.value ?? 0;
  let lastTask = await metric('TaskDuration');
  let lastScript = await metric('ScriptDuration');
  console.log('t_s  tick  fps  p99_ms  max_ms  nodes  heap_mb  log_li  main_ms/s  script_ms/s');
  const t0 = Date.now();
  for (let s = windowS; s <= seconds; s += windowS) {
    await page.waitForTimeout(Math.max(0, t0 + s * 1000 - Date.now()));
    const r = await page.evaluate(() => {
      const t = window.__long.times.splice(0).sort((a, b) => a - b);
      const sum = t.reduce((a, b) => a + b, 0);
      return {
        fps: t.length / (sum / 1000),
        p99: t[Math.floor(t.length * 0.99)] ?? 0,
        max: t[t.length - 1] ?? 0,
        nodes: document.getElementsByTagName('*').length,
        heap: (performance.memory?.usedJSHeapSize ?? 0) / 1048576,
        log: document.querySelectorAll('[role="log"] li').length,
      };
    });
    const task = await metric('TaskDuration');
    const script = await metric('ScriptDuration');
    const [busy, js] = [((task - lastTask) * 1000) / windowS, ((script - lastScript) * 1000) / windowS];
    [lastTask, lastScript] = [task, script];
    console.log(
      `${String(s).padStart(3)}  ${String(s * 5).padStart(4)}  ${r.fps.toFixed(1).padStart(5)}  ${r.p99.toFixed(1).padStart(6)}  ${r.max.toFixed(0).padStart(6)}  ${String(r.nodes).padStart(5)}  ${r.heap.toFixed(1).padStart(6)}  ${String(r.log).padStart(4)}  ${busy.toFixed(0).padStart(8)}  ${js.toFixed(0).padStart(8)}`,
    );
  }
  await context.close();
} finally {
  await browser.close();
  server?.kill();
}
