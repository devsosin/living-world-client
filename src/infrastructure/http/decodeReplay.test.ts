import { mockReplay } from '@/infrastructure/mocks/replay';
import { decodeBattleRecords, decodeReplayResponse } from './decodeReplay';

const enc = (v: unknown) => new TextEncoder().encode(JSON.stringify(v));
const headers = (h: Record<string, string>) => ({ get: (k: string) => h[k] ?? null });

describe('decodeReplayResponse', () => {
  it('reads a format 1 record and the outdated flag', () => {
    const r = decodeReplayResponse(
      headers({ 'X-Format-Version': '1', 'X-Rule-Outdated': 'true' }),
      enc(mockReplay(10)),
    );
    expect(r.kind).toBe('ok');
    if (r.kind === 'ok') {
      expect(r.ruleOutdated).toBe(true);
      expect(r.replay.deltas).toHaveLength(10);
    }
  });

  it('does not read a format it does not know', () => {
    expect(decodeReplayResponse(headers({ 'X-Format-Version': '2' }), enc({}))).toEqual({
      kind: 'unsupported',
      formatVersion: 2,
    });
  });

  it('treats a broken body as unplayable', () => {
    expect(decodeReplayResponse(headers({ 'X-Format-Version': '1' }), enc({ start: 1 })).kind).toBe(
      'unsupported',
    );
    expect(
      decodeReplayResponse(headers({ 'X-Format-Version': '1' }), new Uint8Array([1, 2, 3])).kind,
    ).toBe('unsupported');
  });
});

describe('decodeBattleRecords', () => {
  it('drops malformed rows and keeps paging info', () => {
    const list = decodeBattleRecords({
      battles: [
        {
          battle_id: 3,
          ended_at_ms: 1,
          result: { type: 'victory' },
          summary: 's',
          units: 2,
          ticks: 4,
          rule_version: 1,
          format_version: 1,
        },
        { battle_id: 'x' },
      ],
      current_rule_version: 2,
      next_before: 3,
    });
    expect(list.battles).toHaveLength(1);
    expect(list.battles[0]!.rule_outdated).toBe(false);
    expect(list.next_before).toBe(3);
  });

  it('keeps joint and members, and leaves them out for a single-player record', () => {
    const row = {
      ended_at_ms: 1,
      result: { type: 'victory' },
      summary: 's',
      units: 2,
      ticks: 4,
      rule_version: 1,
      format_version: 1,
    };
    const list = decodeBattleRecords({
      battles: [
        { ...row, battle_id: 1, joint: true, members: [8, 9] },
        { ...row, battle_id: 2 },
      ],
    });
    expect(list.battles[0]).toMatchObject({ joint: true, members: [8, 9] });
    expect(list.battles[1]).not.toHaveProperty('joint');
    expect(list.battles[1]).not.toHaveProperty('members');
  });
});
