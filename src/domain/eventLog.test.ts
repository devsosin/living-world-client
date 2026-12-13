import { MAX_LOG_ENTRIES, MAX_NARRATION_ENTRIES, mergeEvents } from './eventLog';
import type { WorldEvent } from './events';

const ev = (seq: number, text = `e${seq}`): WorldEvent => ({
  seq,
  state_version: seq + 1,
  text,
  kind: 'move_completed',
  payload: { location: 'gate' },
});

describe('mergeEvents', () => {
  it('orders by seq and drops replayed duplicates', () => {
    const merged = mergeEvents([ev(2), ev(1)], [ev(2), ev(3)]);
    expect(merged.map((e) => e.seq)).toEqual([1, 2, 3]);
  });

  it('keeps only the newest entries', () => {
    const many = Array.from({ length: MAX_LOG_ENTRIES + 5 }, (_, i) => ev(i + 1));
    const merged = mergeEvents([], many);
    expect(merged).toHaveLength(MAX_LOG_ENTRIES);
    expect(merged[0]?.seq).toBe(6);
  });
});

describe('narration cap', () => {
  const nar = (seq: number): WorldEvent => ({
    seq,
    state_version: 1,
    text: `n${seq}`,
    kind: 'narration',
    payload: { trigger: 'terrain_changed', text: `n${seq}` },
  });

  it('caps narration separately so action lines survive a long trip', () => {
    const actions = Array.from({ length: 5 }, (_, i) => ev(i + 1));
    const narrations = Array.from({ length: MAX_NARRATION_ENTRIES + 30 }, (_, i) => nar(i + 100));
    const merged = mergeEvents([], [...actions, ...narrations]);
    expect(merged.filter((e) => e.kind === 'move_completed')).toHaveLength(5);
    expect(merged.filter((e) => e.kind === 'narration')).toHaveLength(MAX_NARRATION_ENTRIES);
    expect(merged.map((e) => e.seq)).toEqual([...merged.map((e) => e.seq)].sort((a, b) => a - b));
    expect(merged.at(-1)?.seq).toBe(100 + MAX_NARRATION_ENTRIES + 29);
  });
});
