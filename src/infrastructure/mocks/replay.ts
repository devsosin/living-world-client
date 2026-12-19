import type { BattleDelta, BattleRecord, BattleReplay, DeltaUnit } from '@/domain/battle';

/**
 * A small stored battle for the mock server (`GET /api/battles/:id/replay`): 3 allies walk at 4
 * hostile wolves for `ticks` ticks, then the wolves fall one by one. Real servers send zstd; the
 * mock sends plain JSON (the client reads both).
 */
export const MOCK_REPLAY_BATTLE_ID = 9001;
const SLOTS = 7;
const KEYFRAME_EVERY = 25;

/** The same stored fight as a joint battle: two of the three allies are player characters. */
export const MOCK_JOINT_REPLAY_BATTLE_ID = 9002;

export function mockReplay(ticks = 60, joint = false): BattleReplay {
  const units = Array.from({ length: SLOTS }, (_, i) => ({
    id: i + 1,
    side: i < 3 ? ('allied' as const) : ('hostile' as const),
    is_player: i === 0 || (joint && i === 1),
    ...(joint && i < 3 ? { owner: i === 1 ? 201 : 1 } : {}),
    max_hp: 40,
    max_mp: 0,
    appearance:
      i === 0 || (joint && i === 1)
        ? { job: 'adventurer' }
        : i < 3
          ? { mercenary: true }
          : { species: 'wolf' },
  }));
  const hp = new Array<number>(SLOTS).fill(40);
  const row = (slot: number, tick: number): DeltaUnit => {
    const ally = slot < 3;
    const t = Math.min(tick, 40);
    const x = ally ? 6 + t * 0.2 + slot : 30 - t * 0.2 - (slot - 3);
    const y = 8 + slot * 2;
    const fallen = !ally && hp[slot]! <= 0;
    return [
      slot,
      Math.round(x * 100),
      Math.round(y * 100),
      hp[slot]!,
      0,
      fallen ? 4 : t < 40 ? 1 : 2,
    ];
  };
  const keyframes: BattleDelta[] = [];
  const deltas: BattleDelta[] = [];
  const all = (tick: number): DeltaUnit[] => Array.from({ length: SLOTS }, (_, s) => row(s, tick));
  keyframes.push({ battle_id: MOCK_REPLAY_BATTLE_ID, tick: 0, units: all(0), cd: [], events: [] });
  for (let tick = 1; tick <= ticks; tick++) {
    const events: BattleDelta['events'] = [];
    if (tick > 40 && (tick - 40) % 5 === 0) {
      const foe = 3 + ((tick - 40) / 5 - 1);
      if (foe < SLOTS) {
        hp[foe] = 0;
        events.push({
          type: 'attacked',
          attacker: 1,
          target: foe + 1,
          hit: true,
          damage: 40,
          target_hp: 0,
        });
        events.push({ type: 'defeated', unit: foe + 1 });
      }
    }
    const changed = all(tick).filter((u, i) => tick <= 40 || u[3] !== 40 || i < 3);
    deltas.push({ battle_id: MOCK_REPLAY_BATTLE_ID, tick, units: changed, cd: [], events });
    if (tick % KEYFRAME_EVERY === 0)
      keyframes.push({
        battle_id: MOCK_REPLAY_BATTLE_ID,
        tick,
        units: all(tick),
        cd: [],
        events: [],
      });
  }
  return {
    start: {
      battle_id: MOCK_REPLAY_BATTLE_ID,
      map: { width: 36, height: 20 },
      tick_ms: 200,
      max_ticks: 150,
      units,
      setting: { terrain: 'plain' },
    },
    keyframes,
    deltas,
  };
}

export function mockBattleRecords(): BattleRecord[] {
  return [
    {
      battle_id: MOCK_JOINT_REPLAY_BATTLE_ID,
      ended_at_ms: Date.UTC(2026, 11, 19, 11, 0),
      result: { type: 'victory', experience: 18, gold: 7, drops: [] },
      summary: '승리 · 3 대 4 · 60틱',
      units: SLOTS,
      ticks: 60,
      highlight: false,
      size_bytes: 2600,
      rule_version: 1,
      format_version: 1,
      rule_outdated: false,
      joint: true,
      members: [1, 2],
    },
    {
      battle_id: MOCK_REPLAY_BATTLE_ID,
      ended_at_ms: Date.UTC(2026, 11, 16, 9, 30),
      result: { type: 'victory', experience: 45, gold: 12, drops: [] },
      summary: '승리 · 3 대 4 · 60틱',
      units: SLOTS,
      ticks: 60,
      highlight: false,
      size_bytes: 2400,
      rule_version: 1,
      format_version: 1,
      rule_outdated: false,
    },
    {
      battle_id: 9000,
      ended_at_ms: Date.UTC(2026, 11, 15, 22, 5),
      result: {
        type: 'defeat',
        hp_recovery_ratio: 0.5,
        experience_loss_ratio: 0.1,
        injured_units: [],
      },
      summary: '패배 · 3 대 4 · 45틱',
      units: SLOTS,
      ticks: 45,
      highlight: false,
      size_bytes: 1800,
      rule_version: 0,
      format_version: 1,
      rule_outdated: true,
    },
  ];
}
