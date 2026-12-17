import { CrowdTimeline, type BattleFrame, type BattleStartInfo } from '@/domain/battle';
import { PAD } from '../fieldMetrics';
import { CrowdPainter } from './CrowdPainter';

const start: BattleStartInfo = {
  battle_id: 1,
  map: { width: 40, height: 30 },
  tick_ms: 200,
  max_ticks: 100,
  units: [
    { id: 1, side: 'allied', is_player: true, max_hp: 50, max_mp: 0, attack_range: 6 },
    { id: 2, side: 'hostile', is_player: false, max_hp: 20, max_mp: 0, attack_range: 9 },
  ],
};
const frame = (hp1: number): BattleFrame => ({
  battle_id: 1,
  tick: 1,
  units: [
    { id: 1, pos: [10, 10], hp: hp1, mp: 0, cd: [], state: 'idle' },
    { id: 2, pos: [20, 10], hp: 20, mp: 0, cd: [], state: 'idle' },
  ],
  events: [],
});

/** A 2D context that records `arc` calls (jsdom has none). */
function recordingContext() {
  const arcs: number[][] = [];
  const ctx = new Proxy(
    {},
    {
      get: (_t, name) =>
        name === 'arc'
          ? (...a: number[]) => arcs.push(a)
          : name === 'canvas'
            ? {}
            : () => undefined,
      set: () => true,
    },
  );
  return { ctx, arcs };
}

function paint(hp1: number) {
  const { ctx, arcs } = recordingContext();
  vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
    ctx as unknown as CanvasRenderingContext2D,
  );
  const canvas = document.createElement('canvas');
  const timeline = new CrowdTimeline(start);
  const painter = new CrowdPainter({ canvas, start, timeline, manifest: null });
  painter.resize(800, 600, 1);
  timeline.ingest(frame(hp1), 0);
  painter.draw(0);
  return arcs;
}

afterEach(() => vi.restoreAllMocks());

const PX = Math.min(800 / (40 + PAD * 2), 600 / (30 + PAD * 2)); // CSS px per map unit

describe('CrowdPainter player attack range (CLT-333)', () => {
  it('rings the player with its range in map units, and nobody else', () => {
    const radii = paint(50).map((a) => a[2]!);
    expect(radii.some((r) => Math.abs(r - 6 * PX) < 1e-6)).toBe(true);
    expect(radii.some((r) => Math.abs(r - 9 * PX) < 1e-6)).toBe(false); // the enemy's 9
  });

  it('draws no ring for a fallen player', () => {
    const radii = paint(0).map((a) => a[2]!);
    expect(radii.some((r) => Math.abs(r - 6 * PX) < 1e-6)).toBe(false);
  });
});
