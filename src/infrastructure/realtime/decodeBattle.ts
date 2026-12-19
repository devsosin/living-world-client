import type {
  BattleActionCandidate,
  BattleDelta,
  BattleEnd,
  BattleFrame,
  BattleMessage,
  BattleStartInfo,
  Cooldown,
  DeltaUnit,
  FrameEvent,
  FrameUnit,
  MemberOutcome,
  PartyContribution,
  PartyEnd,
  PartyReward,
  TamedInfo,
} from '@/domain/battle';
import { isUnitState, MEMBER_OUTCOMES } from '@/domain/battle';

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

function decodeUnit(u: unknown): FrameUnit | null {
  if (!isObject(u) || !isNum(u.id) || !isNum(u.hp) || !isNum(u.mp)) return null;
  const { pos } = u;
  if (!Array.isArray(pos) || pos.length !== 2 || !isNum(pos[0]) || !isNum(pos[1])) return null;
  const cd = u.cd === undefined ? [] : u.cd;
  if (!Array.isArray(cd)) return null;
  // A state from a newer server is shown as idle rather than dropping the whole frame.
  const state = isUnitState(u.state) ? u.state : 'idle';
  const { autopilot, ...rest } = u;
  return {
    ...(rest as unknown as FrameUnit),
    pos: [pos[0], pos[1]],
    cd: cd as FrameUnit['cd'],
    state,
    ...(autopilot === true ? { autopilot: true as const } : {}),
  };
}

/** Frame events are display data; unknown `type`s (newer server) are dropped, not fatal. */
const FRAME_EVENT_TYPES = new Set([
  'attacked',
  'defeated',
  'healed',
  'skill_used',
  'unit_skill_used',
  'tame_attempted',
]);

/** Malformed candidates are dropped one by one; a missing list stays missing (server sent none). */
function decodeCandidates(raw: unknown): BattleActionCandidate[] | null {
  if (!Array.isArray(raw)) return null;
  return raw.filter(
    (c): c is BattleActionCandidate =>
      isObject(c) &&
      (c.action_id === 'use_skill' || c.action_id === 'tame') &&
      typeof c.enabled === 'boolean',
  );
}

export function decodeFrame(body: unknown): BattleFrame | null {
  if (!isObject(body) || !isNum(body.battle_id) || !isNum(body.tick)) return null;
  if (!Array.isArray(body.units)) return null;
  const units: FrameUnit[] = [];
  for (const raw of body.units) {
    const unit = decodeUnit(raw);
    if (!unit) return null;
    units.push(unit);
  }
  const rawEvents = body.events === undefined ? [] : body.events;
  if (!Array.isArray(rawEvents)) return null;
  const events = rawEvents.filter(
    (e): e is FrameEvent => isObject(e) && FRAME_EVENT_TYPES.has(e.type as string),
  );
  const frame: BattleFrame = { battle_id: body.battle_id, tick: body.tick, units, events };
  const actions = decodeCandidates(body.available_actions);
  return actions ? { ...frame, available_actions: actions } : frame;
}

/** `battle_delta` body: malformed rows reject the whole message (a half-applied tick would leave units wrong). */
export function decodeDelta(body: Record<string, unknown>): BattleDelta | null {
  if (!isNum(body.battle_id) || !isNum(body.tick)) return null;
  const rawUnits = body.units === undefined ? [] : body.units;
  const rawCd = body.cd === undefined ? [] : body.cd;
  const rawEvents = body.events === undefined ? [] : body.events;
  if (!Array.isArray(rawUnits) || !Array.isArray(rawCd) || !Array.isArray(rawEvents)) return null;
  const units: DeltaUnit[] = [];
  for (const u of rawUnits) {
    if (!Array.isArray(u) || u.length !== 6 || !u.every(isNum)) return null;
    units.push(u as unknown as DeltaUnit);
  }
  const cd: BattleDelta['cd'][number][] = [];
  for (const c of rawCd) {
    if (!Array.isArray(c) || c.length !== 2 || !isNum(c[0]) || !Array.isArray(c[1])) return null;
    cd.push([c[0], c[1] as Cooldown[]]);
  }
  const events = rawEvents.filter(
    (e): e is FrameEvent => isObject(e) && FRAME_EVENT_TYPES.has(e.type as string),
  );
  return { battle_id: body.battle_id, tick: body.tick, units, cd, events };
}

export function isBattleStart(v: unknown): v is BattleStartInfo {
  return (
    isObject(v) &&
    isNum(v.battle_id) &&
    isObject(v.map) &&
    isNum(v.map.width) &&
    isNum(v.map.height) &&
    isNum(v.tick_ms) &&
    isNum(v.max_ticks) &&
    Array.isArray(v.units)
  );
}

/** Validates a `battle_frame` / `battle_snapshot` body and fills the omitted-when-empty fields. */
export function decodeBattleMessage(body: Record<string, unknown>): BattleMessage | null {
  if (body.kind === 'battle_delta') {
    const delta = decodeDelta(body);
    return delta && { kind: 'battle_delta', ...delta };
  }
  if (body.kind === 'battle_frame') {
    const frame = decodeFrame(body);
    return frame && { kind: 'battle_frame', ...frame };
  }
  if (body.kind === 'battle_snapshot') {
    const frame = decodeFrame(body.frame);
    return frame && isBattleStart(body.start)
      ? { kind: 'battle_snapshot', start: body.start, frame }
      : null;
  }
  return null;
}

function decodeTamed(t: unknown): TamedInfo | null {
  if (!isObject(t) || !isNum(t.id) || !isNum(t.hp) || !isNum(t.max_hp)) return null;
  if (t.species !== undefined && typeof t.species !== 'string') return null;
  return t as unknown as TamedInfo;
}

/** `battle_ended` payload; `tamed` is omitted on the wire when empty, so fill `[]`. */
export function decodeBattleEnd(p: Record<string, unknown>): BattleEnd | null {
  if (!isNum(p.battle_id) || !isNum(p.tick) || !isObject(p.result)) return null;
  if (typeof p.result.type !== 'string') return null;
  const party = decodeParty(p.party);
  const raw = p.tamed === undefined ? [] : p.tamed;
  if (!Array.isArray(raw)) return null;
  const tamed: TamedInfo[] = [];
  for (const r of raw) {
    const t = decodeTamed(r);
    if (!t) return null;
    tamed.push(t);
  }
  return {
    battle_id: p.battle_id,
    tick: p.tick,
    result: p.result as BattleEnd['result'],
    tamed,
    ...(p.replay_available === true ? { replay_available: true as const } : {}),
    ...(party ? { party } : {}),
  };
}

const isCount = (v: unknown): v is number => isNum(v) && v >= 0;

function decodeReward(r: unknown): PartyReward | null {
  if (!isObject(r) || !isCount(r.experience) || !isCount(r.gold)) return null;
  return {
    experience: r.experience,
    gold: r.gold,
    drops: Array.isArray(r.drops) ? r.drops.filter((d): d is string => typeof d === 'string') : [],
  };
}

/** `battle_ended.party` (joint battle); a malformed one is dropped so the plain result still shows. */
function decodeParty(raw: unknown): PartyEnd | null {
  if (!isObject(raw) || !isCount(raw.sharers) || !Array.isArray(raw.contributions)) return null;
  const contributions: PartyContribution[] = [];
  for (const c of raw.contributions) {
    if (!isObject(c) || !isNum(c.character) || !isCount(c.damage_dealt) || !isCount(c.damage_taken))
      return null;
    const memberReward = decodeReward(c.reward);
    contributions.push({
      character: c.character,
      damage_dealt: c.damage_dealt,
      damage_taken: c.damage_taken,
      participated: c.participated === true,
      // An outcome from a newer server is left out rather than shown wrongly.
      ...(MEMBER_OUTCOMES.includes(c.outcome as MemberOutcome)
        ? { outcome: c.outcome as MemberOutcome }
        : {}),
      ...(memberReward ? { reward: memberReward } : {}),
    });
  }
  const reward = decodeReward(raw.my_reward);
  return { sharers: raw.sharers, contributions, ...(reward ? { my_reward: reward } : {}) };
}
