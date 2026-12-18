import type { Character } from '@/domain/character';
import { mainStatOf } from '@/domain/statView';
import { ATTRIBUTE_CAPS, statPart } from './statFormulas';
import type {
  AllocationPreview,
  AttributeEntry,
  AttributePart,
  PassiveEntry,
  StatEntry,
  Stats,
  TrainingEntry,
} from '@/domain/stats';
import { baseStatLabel } from '@/domain/labels';
import { withSubject } from './narration';
import type { MockResponse } from './idempotency';
import { itemDef } from './phase2/catalog';
import { effectiveStats, refreshStats } from './phase2/itemActions';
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

/**
 * Total exp at which level `n` begins: D-141 curve `50·m² + floor(max(0, m − 9)³ × 5 ÷ 6)`, `m = n − 1`
 * (mock copy of the server rule; the client reads the thresholds from the snapshot).
 * Lv10 4,050 · Lv11 5,000 · Lv100 1,097,550 · Lv999 855,934,924.
 */
export function expAtLevel(n: number): number {
  const m = Math.min(Math.max(n, 1), MOCK_MAX_LEVEL) - 1;
  const late = Math.max(0, m - 9);
  return 50 * m * m + Math.floor((late * late * late * 5) / 6);
}

/** Cap and exp thresholds the mock sends, from the character's level. */
function syncLevelFields(c: Character): void {
  const cap = trainingCap(c.level);
  for (const t of c.training ?? []) t.cap = cap;
  c.level_cap = MOCK_MAX_LEVEL;
  c.exp_level_start = expAtLevel(c.level);
  c.exp_next_level = c.level >= MOCK_MAX_LEVEL ? null : expAtLevel(c.level + 1);
}

/** Most training points a stat may gain at `level` (design/33: `min(8, 1 + floor(level ÷ 10))`; mock copy of the server rule). */
export const trainingCap = (level: number): number => Math.min(8, 1 + Math.floor(level / 10));

/** What the seed's legacy values hold beyond the formulas (class and passive bonuses of the mock). */
const SEED_REMAINDER: Readonly<Record<string, number>> = { max_hp: 20, max_mp: 1 };

/** Attributes the server lists: the six, then crit (1/100 %p), move and attack speed (%). */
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
  for (const s of c.base_stats ?? []) {
    // Training points are the mock's hidden share of the total (the wire carries only `total`).
    const trained = c.training?.find((t) => t.stat === s.id)?.gained ?? 0;
    s.total = s.base + s.growth + s.allocated + trained;
  }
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
    total: 0,
  }));
  recomputeTotals(c);
  c.unspent_points = unspent;
  syncLevelFields(c);
  c.passives = [
    { id: 'walking', level: 2, phrase: '걸음이 가벼워지고 있다' },
    { id: 'toughness', level: 1, phrase: '맞는 데 아직 서툴다' },
  ] satisfies PassiveEntry[];
  c.training = [
    { stat: 'str', progress: 40, next_at: 100, gained: 0, cap: 1, daily_left: 1 },
    { stat: 'vit', progress: 310, next_at: 1200, gained: 0, cap: 1, daily_left: 1 },
    { stat: 'agi', progress: 60, next_at: 150, gained: 0, cap: 1, daily_left: 1 },
    { stat: 'int', progress: 12, next_at: 80, gained: 0, cap: 1, daily_left: 1 },
  ] satisfies TrainingEntry[];
  syncLevelFields(c);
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

/** Coarse phrase of a weapon mastery tier (1..5), like the server's `passives[].phrase`. */
const WEAPON_PHRASES = [
  '아직 손에 설다',
  '손에 익어 간다',
  '제법 능숙하다',
  '숙련된 솜씨다',
  '달인의 경지다',
];

/** Snapshot `passives`: the activity passives plus one `weapon_<type>` entry per family used so far. */
export function passivesView(c: Character): PassiveEntry[] {
  const weapons = (c.weapon_proficiency ?? []).map((p): PassiveEntry => ({
    id: `weapon_${p.weapon_type}`,
    level: p.level,
    phrase: WEAPON_PHRASES[Math.min(5, Math.max(1, p.level)) - 1]!,
  }));
  return [...(c.passives ?? []).filter((p) => !p.id.startsWith('weapon_')), ...weapons];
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
    const sum = parts.reduce((a, p) => a + p.value, 0);
    const cap = ATTRIBUTE_CAPS[id];
    return { id, value: cap === undefined ? sum : Math.min(cap, sum), parts };
  });
}

function reclamp(c: Character): void {
  syncLegacy(c);
  refreshStats(c);
}

/**
 * `allocate_stat`: one point, instant and final. Like the server: unknown stat `TARGET_NOT_FOUND`,
 * an `amount` other than 1 `INVALID_ACTION`, battle `IN_BATTLE`, no points `NO_UNSPENT_POINTS`.
 */
export function allocateStat(
  { state }: Ctx,
  statId: string | undefined,
  amount: number | undefined,
): MockResponse {
  const c = state.character;
  const entry = c.base_stats?.find((s) => s.id === statId);
  if (!entry) return reject(state, 'TARGET_NOT_FOUND', '그런 스탯은 없습니다.');
  if (amount !== undefined && amount !== 1) {
    return reject(state, 'INVALID_ACTION', '스탯은 한 번에 1포인트씩 올립니다.');
  }
  if (state.encounter) return reject(state, 'IN_BATTLE', '전투 중에는 월드 행동을 할 수 없다');
  if ((c.unspent_points ?? 0) < 1) {
    return reject(state, 'NO_UNSPENT_POINTS', '배분할 스탯 포인트가 모자라다');
  }
  const before = attributesView(c, effectiveStats(c));
  entry.allocated += 1;
  c.unspent_points = (c.unspent_points ?? 0) - 1;
  recomputeTotals(c);
  reclamp(c);
  const changes = attributesView(c, effectiveStats(c)).flatMap((a) => {
    const was = before.find((x) => x.id === a.id)?.value;
    return was === undefined || was === a.value ? [] : [{ id: a.id, before: was, after: a.value }];
  });
  confirm(
    state,
    {
      kind: 'stat_allocated',
      payload: { stat: entry.id, unspent_points: c.unspent_points, changes },
    },
    `${withSubject(baseStatLabel(entry.id))} 1 올랐습니다.`,
  );
  return accept(state, null, 0);
}

/** Mock stamina cost of one dummy hit (server: 2). */
const DUMMY_STAMINA = 2;
/** Mock bar gain of one hit, as a share of `next_at` (the units are arbitrary on the wire). */
const DUMMY_STEP = 0.25;

const bowEquipped = (c: Character) => weaponOf(c) === 'bow';

/** Like the server: offered only standing still at a node, outside battle and dungeons, never with a bow. */
export function canTrainDummy(state: WorldState): boolean {
  const c = state.character;
  return (
    !state.movement &&
    !state.encounter &&
    !state.p2.dungeon &&
    c.position.type === 'at_node' &&
    !bowEquipped(c)
  );
}

/**
 * `train_dummy`: one hit (2 stamina). A staff fills 지능, everything else 힘. A full bar gives +1
 * only below the level cap and with a turn left today, as a `stat_trained` event; otherwise the hit
 * just bumps `state_version` (the bar is read from the next snapshot).
 */
export function trainDummy({ state }: Ctx): MockResponse {
  const c = state.character;
  if (state.encounter) return reject(state, 'IN_BATTLE', '전투 중에는 월드 행동을 할 수 없다');
  if (c.auto_training) {
    return reject(state, 'INVALID_ACTION', '자동 수련 중에는 직접 칠 수 없다.');
  }
  if (!canTrainDummy(state)) {
    return reject(state, 'INVALID_ACTION', '훈련장이 있는 정착지에서 가만히 서 있어야 한다.');
  }
  if (!c.stamina || c.stamina.current < DUMMY_STAMINA) {
    return reject(state, 'INVALID_ACTION', '스태미나가 모자란다.');
  }
  c.stamina.current -= DUMMY_STAMINA;
  const entry = c.training?.find((t) => t.stat === (weaponOf(c) === 'staff' ? 'int' : 'str'));
  const stat = c.base_stats?.find((s) => s.id === entry?.stat);
  if (!entry || !stat) return accept(state, null, 0);
  if (entry.gained >= entry.cap || entry.daily_left < 1) {
    state.version += 1;
    return accept(state, null, 0);
  }
  entry.progress += entry.next_at * DUMMY_STEP;
  if (entry.progress < entry.next_at) {
    state.version += 1;
    return accept(state, null, 0);
  }
  const before = attributesView(c, effectiveStats(c));
  entry.progress = 0;
  entry.gained += 1;
  entry.daily_left -= 1;
  recomputeTotals(c);
  reclamp(c);
  const changes = attributesView(c, effectiveStats(c)).flatMap((a) => {
    const was = before.find((x) => x.id === a.id)?.value;
    return was === undefined || was === a.value ? [] : [{ id: a.id, before: was, after: a.value }];
  });
  confirm(
    state,
    { kind: 'stat_trained', payload: { stat: stat.id, total: stat.total, changes } },
    `${withSubject(baseStatLabel(stat.id))} 1 올랐습니다.`,
  );
  return accept(state, null, 0);
}

/**
 * `GET allocation_preview`: for each stat, the attributes before and after one more point
 * (all of them, unchanged ones too, like the server). Read-only: works on copies.
 */
export function allocationPreview({ state }: Ctx): AllocationPreview {
  const c = state.character;
  const now = attributesView(c, effectiveStats(c));
  return {
    unspent_points: c.unspent_points ?? 0,
    state_version: state.version,
    stats: (c.base_stats ?? []).map((s) => {
      const copy = structuredClone(c);
      const entry = copy.base_stats?.find((e) => e.id === s.id);
      if (entry) entry.allocated += 1;
      recomputeTotals(copy);
      reclamp(copy);
      const next = attributesView(copy, effectiveStats(copy));
      return {
        stat: s.id,
        attributes: now.slice(0, 6).map((a) => ({
          id: a.id,
          before: a.value,
          after: next.find((x) => x.id === a.id)?.value ?? a.value,
        })),
      };
    }),
  };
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
        points: gained,
        unspent_points: c.unspent_points,
      },
    },
    gained === 1
      ? `레벨이 올랐다. 스탯 포인트 1개를 얻었다.`
      : `레벨이 ${from}에서 ${c.level}로 올랐다. 스탯 포인트 ${gained}개를 얻었다.`,
  );
  return true;
}

const AUTO_KINDS = { melee: 'dummy_melee', staff: 'staff_dummy' } as const;

/**
 * `start_training` (design/34 C): idempotent, ignores `expected_state_version` (no 409). Sets the
 * snapshot's `auto_training` and sends a `training_progress` (no counts). The mock does not tick:
 * hits are added with `MockWorld.tickAutoTraining` (tests, dev tools).
 */
export function startTraining({ state }: Ctx): MockResponse {
  const c = state.character;
  if (c.auto_training) return accept(state, null, 0);
  if (state.encounter) return reject(state, 'IN_BATTLE', '전투 중에는 월드 행동을 할 수 없다');
  if (!canTrainDummy(state)) {
    return reject(state, 'INVALID_ACTION', '훈련장이 있는 정착지에서 가만히 서 있어야 한다.');
  }
  if (!c.stamina || c.stamina.current < DUMMY_STAMINA) {
    return reject(state, 'INVALID_ACTION', '스태미나가 모자란다.');
  }
  const kind = weaponOf(c) === 'staff' ? AUTO_KINDS.staff : AUTO_KINDS.melee;
  c.auto_training = { kind, gained: [] };
  confirm(
    state,
    { kind: 'training_progress', payload: { kind, gained: [] } },
    '자동 수련을 시작했다.',
  );
  return accept(state, null, 0);
}

/** `stop_training`: idempotent (nothing running = accepted, no event), ignores `expected_state_version`. */
export function stopTraining({ state }: Ctx, stopped = 'manual'): MockResponse {
  const auto = state.character.auto_training;
  if (!auto) return accept(state, null, 0);
  delete state.character.auto_training;
  confirm(
    state,
    { kind: 'training_progress', payload: { ...auto, stopped } },
    '자동 수련이 멈췄다.',
  );
  return accept(state, null, 0);
}

/** Runs `hits` auto-training ticks (2 stamina each); stops with `stamina_empty` when the stamina runs out. */
export function tickAutoTraining(ctx: Ctx, hits: number): void {
  const { state } = ctx;
  const c = state.character;
  const auto = c.auto_training;
  if (!auto) return;
  for (let i = 0; i < hits; i += 1) {
    if (!c.stamina || c.stamina.current < DUMMY_STAMINA) {
      stopTraining(ctx, 'stamina_empty');
      return;
    }
    c.stamina.current -= DUMMY_STAMINA;
  }
  confirm(state, { kind: 'training_progress', payload: { ...auto } }, '자동 수련이 이어지고 있다.');
}
