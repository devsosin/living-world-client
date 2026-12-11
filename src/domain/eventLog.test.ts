import { MAX_LOG_ENTRIES, mergeEvents } from './eventLog';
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
