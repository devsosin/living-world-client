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

describe('staging_updated', () => {
  const late = (seq: number, target: number, text: string): WorldEvent => ({
    seq,
    state_version: 1,
    text: 'x',
    kind: 'staging_updated',
    payload: { event_seq: target, staging: { text, source: 'ai' } },
  });
  const line = (seq: number): WorldEvent => ({
    seq,
    state_version: 1,
    text: '템플릿',
    kind: 'dialogue_line',
    payload: {
      dialogue_id: 'd',
      npc_id: 'n',
      line: { text: '템플릿', source: 'template' },
      choices: [],
    },
  });

  it('swaps the staging into the named event and keeps the update out of the log', () => {
    const merged = mergeEvents([ev(1), line(2)], [late(3, 1, 'AI')]);
    expect(merged.map((e) => e.seq)).toEqual([1, 2]);
    expect(merged[0]?.staging).toEqual({ text: 'AI', source: 'ai' });
  });

  it('also rewrites the line of a dialogue_line', () => {
    const merged = mergeEvents([line(2)], [late(3, 2, '대사')]);
    const e = merged[0];
    expect(e?.kind === 'dialogue_line' && e.payload.line).toEqual({ text: '대사', source: 'ai' });
  });

  it('drops an update whose target is not in the log', () => {
    expect(mergeEvents([ev(1)], [late(9, 5, 'AI')]).map((e) => e.seq)).toEqual([1]);
  });
});
