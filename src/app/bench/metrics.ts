/** Frame-time statistics of one benchmark run (rAF intervals), see `scripts/bench/battle-bench.mjs`. */
export interface BenchResult {
  frames: number;
  durationMs: number;
  fpsAvg: number;
  /** fps at the 99th-percentile frame time: the "1% low". */
  fps1Low: number;
  frameP50: number;
  frameP95: number;
  frameP99: number;
  frameMax: number;
  longTasks: number;
  longTaskMs: number;
  heapStartMb: number | null;
  heapEndMb: number | null;
  /** Mean wall time of one message decode + store update, ms (the part of a tick outside rendering). */
  tickApplyMsAvg: number;
  tickApplyMsMax: number;
}

const percentile = (sorted: number[], p: number) =>
  sorted.length ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * p))]! : 0;

const heapMb = (): number | null => {
  const m = (performance as unknown as { memory?: { usedJSHeapSize: number } }).memory;
  return m ? Math.round((m.usedJSHeapSize / 1048576) * 10) / 10 : null;
};

/** Records requestAnimationFrame intervals and long tasks until `stop()`. */
export function startRecording(applyTimes: number[]) {
  const deltas: number[] = [];
  let last = 0;
  let id = 0;
  let longTasks = 0;
  let longTaskMs = 0;
  const t0 = performance.now();
  const heapStart = heapMb();
  let observer: PerformanceObserver | null = null;
  try {
    observer = new PerformanceObserver((list) => {
      for (const e of list.getEntries()) {
        longTasks += 1;
        longTaskMs += e.duration;
      }
    });
    observer.observe({ entryTypes: ['longtask'] });
  } catch {
    observer = null;
  }
  const loop = (now: number) => {
    if (last) deltas.push(now - last);
    last = now;
    id = requestAnimationFrame(loop);
  };
  id = requestAnimationFrame(loop);
  return (): BenchResult => {
    cancelAnimationFrame(id);
    observer?.disconnect();
    const sorted = [...deltas].sort((a, b) => a - b);
    const total = deltas.reduce((a, b) => a + b, 0);
    const p99 = percentile(sorted, 0.99);
    const apply = applyTimes.length ? applyTimes.reduce((a, b) => a + b, 0) / applyTimes.length : 0;
    const r1 = (n: number) => Math.round(n * 10) / 10;
    return {
      frames: deltas.length,
      durationMs: Math.round(performance.now() - t0),
      fpsAvg: total ? r1((deltas.length * 1000) / total) : 0,
      fps1Low: p99 ? r1(1000 / p99) : 0,
      frameP50: r1(percentile(sorted, 0.5)),
      frameP95: r1(percentile(sorted, 0.95)),
      frameP99: r1(p99),
      frameMax: r1(sorted.at(-1) ?? 0),
      longTasks,
      longTaskMs: Math.round(longTaskMs),
      heapStartMb: heapStart,
      heapEndMb: heapMb(),
      tickApplyMsAvg: Math.round(apply * 100) / 100,
      tickApplyMsMax: Math.round(Math.max(0, ...applyTimes) * 100) / 100,
    };
  };
}
