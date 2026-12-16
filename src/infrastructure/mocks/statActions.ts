import type { Character } from '@/domain/character';
import { ATTRIBUTE_CAPS, mainStatOf, statPart } from '@/domain/statFormulas';
import type {
  AttributeEntry,
  AttributePart,
  PassiveEntry,
  StatEntry,
  Stats,
  TrainingEntry,
} from '@/domain/stats';
import { baseStatLabel } from '@/domain/labels';
import type { MockResponse } from './idempotency';
import { itemDef } from './phase2/catalog';
import { refreshStats } from './phase2/itemActions';
import { accept, confirm, reject, type Ctx, type WorldState } from './worldState';

/** Server cap (design/33, D-132). The mock has no snapshot field for it yet. */
export const MOCK_MAX_LEVEL = 999;

/** Adventurer table of design/33 (모험가): base 6/8/3/5, growth per level 2/0.75/1/2. */
const ADVENTURER: readonly { id: string; base: number; growth: number }[] = [
  { id: 'str', base: 6, growth: 2 },
  { id: 'vit', base: 8, growth: 0.75 },
  { id: 'agi', base: 3, growth: 1 },
  { id: 'int', base: 5, growth: 2 },
];

/** Total exp at which level `n` begins: D-137 curve `50·m² + floor(m³÷12)`, `m = n − 1` (mock copy of the server rule). */
export function expAtLevel(n: number): number {
  const m = n - 1;
  return 50 * m * m + Math.floor((m * m * m) / 12);
}

/** Cap and exp thresholds the mock sends, from the character's level. */
function syncLevelFields(c: Character): void {
  c.level_cap = MOCK_MAX_LEVEL;
  c.exp_level_start = expAtLevel(c.level);
  c.exp_next_level = c.level >= MOCK_MAX_LEVEL ? null : expAtLevel(c.level + 1);
}

/** What the seed's legacy values hold beyond the formulas (class and passive bonuses of the mock). */
const SEED_REMAINDER: Readonly<Record<string, number>> = { max_hp: 20, max_mp: 1 };

/** Attributes the mock lists, in screen order. */
const ATTRIBUTE_IDS = [
  'max_hp',
  'max_mp',
  'attack',
  'defense',
  'accuracy',
  'evasion',
  'crit_chance',
  'move_speed',
  'attack_speed',
] as const;

const weaponOf = (c: Character) => {
  const id = c.equipment?.weapon;
  return id ? (itemDef(id)?.weapon_type ?? null) : null;
};

const totals = (c: Character): Record<string, number> =>
  Object.fromEntries((c.base_stats ?? []).map((s) => [s.id, s.total]));

function recomputeTotals(c: Character): void {
  for (const s of c.base_stats ?? []) s.total = s.base + s.growth + s.allocated + s.trained;
}

/**
 * Adds the design/33 fields to a mock character: base stats that reproduce the seed values,
 * unspent points for the levels gained so far, training and passives.
 */
export function withStatSystem(base: Character, unspent: number): Character {
  const c: Character = { ...base };
  c.base_stats = ADVENTURER.map((t): StatEntry => ({
    id: t.id,
    base: t.base,
    growth: Math.floor(t.growth * (c.level - 1)),
    allocated: 0,
    trained: 0,
    total: 0,
  }));
  recomputeTotals(c);
  c.unspent_points = unspent;
  syncLevelFields(c);
  c.passives = [
    { id: 'walking', level: 2, progress: 640, next_at: 1800 },
    { id: 'toughness', level: 1, progress: 12, next_at: 40 },
  ] satisfies PassiveEntry[];
  c.training = [
    { stat: 'str', progress: 40, next_at: 100, gained: 0, cap: 1, daily_left: 1 },
    { stat: 'vit', progress: 310, next_at: 1200, gained: 0, cap: 1, daily_left: 1 },
    { stat: 'agi', progress: 60, next_at: 150, gained: 0, cap: 1, daily_left: 1 },
    { stat: 'int', progress: 12, next_at: 80, gained: 0, cap: 1, daily_left: 1 },
  ] satisfies TrainingEntry[];
  syncLegacy(c);
  return c;
}

/** Legacy six values = formulas of the stats + the mock's constant remainder (equipment is added elsewhere). */
export function syncLegacy(c: Character): void {
  const t = totals(c);
  const w = weaponOf(c);
  for (const k of ['max_hp', 'max_mp', 'attack', 'defense', 'accuracy', 'evasion'] as const) {
    c.stats[k] = (statPart(k, t, w) ?? 0) + (SEED_REMAINDER[k] ?? 0);
  }
}

/** Snapshot `attributes`: the formula part, equipment and the mock's remainder, summing to the value. */
export function attributesView(c: Character, effective: Stats): AttributeEntry[] {
  const t = totals(c);
  const w = weaponOf(c);
  return ATTRIBUTE_IDS.map((id): AttributeEntry => {
    const formula = statPart(id, t, w) ?? 0;
    const parts: AttributePart[] = [{ source: 'stat', ref: mainStatOf(id, w), value: formula }];
    const legacy = id in c.stats ? id : undefined;
    if (legacy) {
      const key = legacy as keyof typeof c.stats;
      const rest = SEED_REMAINDER[id] ?? 0;
      if (rest) parts.push({ source: 'passive', ref: 'toughness', value: rest });
      const gear = effective[key] - c.stats[key];
      if (gear) parts.push({ source: 'gear', ref: c.equipment?.weapon ?? 'gear', value: gear });
    }
    if (id === 'attack_speed' && w === 'sword') {
      parts.push({ source: 'mastery', ref: 'weapon_sword', value: 0 });
    }
    const sum = parts.reduce((a, p) => a + p.value, 0);
    const cap = ATTRIBUTE_CAPS[id];
    return { id, value: cap === undefined ? sum : Math.min(cap, sum), parts };
  });
}

function reclamp(c: Character): void {
  syncLegacy(c);
  refreshStats(c);
}

/** `allocate_stat`: instant and final. Refused in battle, without points, or for a stat that is not listed. */
export function allocateStat(
  { state }: Ctx,
  statId: string | undefined,
  amount: number | undefined,
): MockResponse {
  const c = state.character;
  const entry = c.base_stats?.find((s) => s.id === statId);
  const count = amount ?? 1;
  if (!entry || !Number.isInteger(count) || count < 1) {
    return reject(state, 'INVALID_ACTION', '그런 스탯은 없습니다.');
  }
  if (state.encounter) return reject(state, 'IN_BATTLE', '전투 중에는 스탯을 올릴 수 없습니다.');
  if ((c.unspent_points ?? 0) < count) {
    return reject(state, 'NO_UNSPENT_POINTS', '쓸 수 있는 포인트가 모자랍니다.');
  }
  entry.allocated += count;
  c.unspent_points = (c.unspent_points ?? 0) - count;
  recomputeTotals(c);
  reclamp(c);
  confirm(
    state,
    {
      kind: 'stat_allocated',
      payload: {
        stat: entry.id,
        amount: count,
        total: entry.total,
        unspent_points: c.unspent_points,
      },
    },
    `${baseStatLabel(entry.id)}에 포인트 ${count}개를 썼다.`,
  );
  return accept(state, null, 0);
}

/**
 * Dev/test shortcut: the character gains `levels` levels at once (a big battle, a world event).
 * Like the server: level and points rise together, one `stat_points_gained` covers all of them,
 * and the level never passes the cap. Returns false at the cap.
 */
export function gainLevels(state: WorldState, levels: number): boolean {
  const c = state.character;
  const gained = Math.min(levels, MOCK_MAX_LEVEL - c.level);
  if (gained < 1) return false;
  const from = c.level;
  c.level += gained;
  c.unspent_points = (c.unspent_points ?? 0) + gained;
  for (const t of ADVENTURER) {
    const s = c.base_stats?.find((e) => e.id === t.id);
    if (s) s.growth = Math.floor(t.growth * (c.level - 1));
  }
  recomputeTotals(c);
  reclamp(c);
  // Like a won fight: the exp lands at the start of the new level, so the bar starts empty.
  c.exp = Math.max(c.exp, expAtLevel(c.level));
  syncLevelFields(c);
  confirm(
    state,
    {
      kind: 'stat_points_gained',
      payload: {
        amount: gained,
        unspent_points: c.unspent_points,
        from_level: from,
        to_level: c.level,
      },
    },
    gained === 1
      ? `레벨이 올랐다. 스탯 포인트 1개를 얻었다.`
      : `레벨이 ${from}에서 ${c.level}로 올랐다. 스탯 포인트 ${gained}개를 얻었다.`,
  );
  return true;
}
