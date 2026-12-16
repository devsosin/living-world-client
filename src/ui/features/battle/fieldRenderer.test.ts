import { CANVAS_MIN_UNITS, fieldRendererFor, forceFieldRenderer } from './fieldRenderer';
import { fieldScale, LOD_UNITS } from './fieldMetrics';
import { LOG_LIMIT, describeFrame } from './logLines';
import type { BattleFrame, BattleStartInfo } from '@/domain/battle';

describe('fieldRendererFor', () => {
  afterEach(() => forceFieldRenderer(null));

  it('keeps small fights on the SVG field and draws big ones on a canvas', () => {
    expect(fieldRendererFor(32)).toBe('svg');
    expect(fieldRendererFor(CANVAS_MIN_UNITS - 1)).toBe('svg');
    expect(fieldRendererFor(CANVAS_MIN_UNITS)).toBe('canvas');
    expect(fieldRendererFor(2000)).toBe('canvas');
  });

  it('can be forced (benchmark, visual comparison)', () => {
    forceFieldRenderer('canvas');
    expect(fieldRendererFor(3)).toBe('canvas');
    forceFieldRenderer('svg');
    expect(fieldRendererFor(2000)).toBe('svg');
  });
});

describe('fieldScale', () => {
  it('caps the sprite zoom when asked to (crowd LOD) and otherwise leaves it', () => {
    expect(fieldScale(25, 2000, 16).zoom).toBe(3);
    expect(fieldScale(25, 2000, 16, 1).zoom).toBe(1);
    expect(LOD_UNITS).toBeGreaterThan(CANVAS_MIN_UNITS);
  });
});

describe('describeFrame in a big fight', () => {
  it('turns only the newest meaningful events into lines, never one per hit', () => {
    const start = {
      battle_id: 1,
      map: { width: 48, height: 32 },
      tick_ms: 200,
      max_ticks: 10,
      units: [
        { id: 1, side: 'allied', is_player: true, max_hp: 10, max_mp: 0 },
        { id: 2, side: 'hostile', is_player: false, max_hp: 10, max_mp: 0 },
      ],
    } satisfies BattleStartInfo;
    const frame: BattleFrame = {
      battle_id: 1,
      tick: 9,
      units: [],
      events: [
        ...Array.from({ length: 800 }, () => ({
          type: 'attacked' as const,
          attacker: 1,
          target: 2,
          hit: true,
          damage: 5,
          target_hp: 1,
        })),
        ...Array.from({ length: 800 }, (_, i) => ({
          type: 'defeated' as const,
          unit: i === 799 ? 2 : 1,
        })),
      ],
    };
    const lines = describeFrame(start, frame);
    expect(lines).toHaveLength(LOG_LIMIT);
    expect(lines.every((l) => l.text.endsWith('쓰러짐'))).toBe(true);
    expect(lines.at(-1)?.text).toContain('적 1');
  });
});
