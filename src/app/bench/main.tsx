import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import type { ApiPort } from '@/application/ports';
import { decodeBattleMessage } from '@/infrastructure/realtime/decodeBattle';
import { createHttpAssets } from '@/infrastructure/http/assets';
import { battleStore } from '@/state/battleStore';
import { ApiContext } from '@/ui/hooks/apiContext';
import { AssetsProvider } from '@/ui/hooks/AssetsProvider';
import { ReplayScreen } from '@/ui/features/replay/ReplayScreen';
import { uiStore } from '@/state/uiStore';
import { BattleScreen } from '@/ui/features/battle/BattleScreen';
import { forceFieldRenderer } from '@/ui/features/battle/fieldRenderer';
import '@/styles/index.css';
import { startRecording, type BenchResult } from './metrics';
import { BENCH_SIZES, SyntheticBattle } from './synthetic';

/**
 * Dev-only battle render benchmark (`/bench.html?size=1000v1000&mode=frame`). It feeds the real
 * battle store through the real decoder at the server tick rate (5 per second) and records frame
 * times; `scripts/bench/battle-bench.mjs` drives it with Playwright. Not part of the production build.
 */
const params = new URLSearchParams(location.search);
const size = BENCH_SIZES[params.get('size') ?? '12v20'] ?? BENCH_SIZES['12v20']!;
const modeParam = params.get('mode');
const replayMode = modeParam === 'replay';
const mode = modeParam === 'delta' ? 'delta' : 'frame';
// `period` = how often frames really arrive (a real engine sends every ~202 ms for tick_ms 200); start.tick_ms stays 200.
const TICK_MS = Number(params.get('period') ?? 200);
const renderer = params.get('renderer');
if (renderer === 'svg' || renderer === 'canvas') forceFieldRenderer(renderer);

// No server here: the snapshot never arrives, the screen copes without it.
// Replay mode: the whole fight is recorded up front and played back by the real replay screen (CLT-115).
let recorded: ReturnType<SyntheticBattle['recordReplay']> | null = null;
const api = {
  getSnapshot: () => new Promise(() => {}),
  getBattleReplay: () =>
    Promise.resolve({ kind: 'ok', replay: recorded, ruleOutdated: false, formatVersion: 1 }),
} as unknown as ApiPort;
const queryClient = new QueryClient();
const assets = createHttpAssets();

const applyTimes: number[] = [];
const battle = new SyntheticBattle(size);
if (replayMode) recorded = battle.recordReplay(150);

let first = true;
function feed() {
  // A delta stream starts from a snapshot, as the server's does on connect.
  const raw =
    mode === 'delta' ? (first ? battle.nextSnapshot() : battle.nextDelta()) : battle.nextFrame();
  first = false;
  const t = performance.now();
  const message = decodeBattleMessage(JSON.parse(raw) as Record<string, unknown>);
  if (message) battleStore.getState().receive(message);
  applyTimes.push(performance.now() - t);
}

declare global {
  interface Window {
    __bench: { run(ms: number): Promise<BenchResult>; ready: boolean };
  }
}

let timer = 0;
window.__bench = {
  ready: false,
  run(ms) {
    applyTimes.length = 0;
    const stop = startRecording(applyTimes);
    return new Promise((resolve) => setTimeout(() => resolve(stop()), ms));
  },
};

if (!replayMode) {
  battleStore.getState().startBattle(battle.start);
  feed();
}
// A steady tick source (drift-corrected), like the server's tick loop.
let next = performance.now() + TICK_MS;
const tick = () => {
  feed();
  next += TICK_MS;
  timer = window.setTimeout(tick, Math.max(0, next - performance.now()));
};
if (!replayMode) timer = window.setTimeout(tick, TICK_MS);
window.addEventListener('pagehide', () => clearTimeout(timer));
window.__bench.ready = true;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <ApiContext value={api}>
        <AssetsProvider port={assets}>
          <div className="flex h-screen w-screen">
            {replayMode ? <ReplayScreen /> : <BattleScreen className="h-full w-full" />}
          </div>
        </AssetsProvider>
      </ApiContext>
    </QueryClientProvider>
  </StrictMode>,
);

if (replayMode) {
  uiStore.getState().openReplay(1);
  // Play at the requested speed (default 1x) and restart when the record ends.
  const speed = params.get('speed') ?? '1';
  setInterval(() => {
    const click = (name: string) =>
      [...document.querySelectorAll('button')].find((b) => b.textContent === name)?.click();
    click('처음부터');
    if (document.querySelector('[aria-label="재생 속도"] [aria-pressed="false"]'))
      click(`${speed}배`);
    click('재생');
  }, 400);
}
