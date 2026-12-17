import type { ErrorCode } from '@/domain/actions';
import type { Unit } from '@/domain/army';
import type { RecruitBlock, Tavern, TavernCandidate } from '@/domain/places';
import type { MockResponse } from '../idempotency';
import { accept, confirm, reject, type Ctx, type WorldState } from '../worldState';
import { withObject } from '../narration';
import { withJob } from '../unitJobs';
import { withUnitSheet } from '../unitStats';
import { atShop } from './shopActions';

type Preset = Omit<TavernCandidate, 'blocked'>;

const PRESETS: Preset[] = [
  {
    id: 'shield_soldier',
    name: '방패병',
    stats: { max_hp: 80, max_mp: 0, attack: 6, defense: 8, accuracy: 4, evasion: 2 },
    wage: 8,
    signing_fee: 60,
    required_level: 2,
  },
  {
    id: 'raider',
    name: '약탈병',
    stats: { max_hp: 60, max_mp: 0, attack: 11, defense: 3, accuracy: 5, evasion: 3 },
    wage: 9,
    signing_fee: 80,
    required_level: 4,
  },
];

/** The mock's tavern stands where its shop does (the gate). */
export const atTavern = atShop;

/** Mock stand-in for the server's verdict: level, then slots, then gold (same order as the refusals). */
function blockOf(state: WorldState, p: Preset): RecruitBlock | undefined {
  if (state.character.level < p.required_level) return 'level_too_low';
  if (state.units.length >= state.slotLimit) return 'squad_full';
  if (state.character.gold < p.signing_fee) return 'not_enough_gold';
  return undefined;
}

export function tavernView(state: WorldState): Tavern {
  return {
    tavern_id: 'gate_tavern',
    // Overall odds only: a candidate's own rarity and job stay hidden until the hire (gacha feel).
    rarity_odds: [
      { rarity: 'common', permille: 750 },
      { rarity: 'rare', permille: 200 },
      { rarity: 'epic', permille: 45 },
      { rarity: 'legendary', permille: 5 },
    ],
    candidates: PRESETS.map((p) => {
      const blocked = blockOf(state, p);
      return { ...structuredClone(p), ...(blocked ? { blocked } : {}) };
    }),
  };
}

/** `recruit_mercenary` / `dismiss_unit` on offer (recruit only when someone can be hired now). */
export function tavernActions(state: WorldState): ('recruit_mercenary' | 'dismiss_unit')[] {
  const out: ('recruit_mercenary' | 'dismiss_unit')[] = [];
  if (atTavern({ state, gameSeconds: () => 0 }) && PRESETS.some((p) => !blockOf(state, p))) {
    out.push('recruit_mercenary');
  }
  if (
    !state.encounter &&
    !state.p2.dungeon &&
    state.units.some((u) => u.kind.type === 'mercenary')
  ) {
    out.push('dismiss_unit');
  }
  return out;
}

const BLOCK_REJECTION: Record<RecruitBlock, [ErrorCode, string]> = {
  level_too_low: ['LEVEL_TOO_LOW', '레벨이 모자란다.'],
  squad_full: ['SQUAD_FULL', '지휘 슬롯이 가득 찼다.'],
  not_enough_gold: ['NOT_ENOUGH_GOLD', '계약금이 모자란다.'],
};

export function recruitMercenary(ctx: Ctx, id: string | undefined): MockResponse {
  const { state } = ctx;
  if (!atTavern(ctx)) return reject(state, 'NOT_AT_TAVERN', '주점이 있는 정착지에 있어야 한다.');
  const preset = PRESETS.find((p) => p.id === id);
  if (!preset) return reject(state, 'TARGET_NOT_FOUND', '그런 용병 후보는 없다.');
  const blocked = blockOf(state, preset);
  if (blocked) return reject(state, ...BLOCK_REJECTION[blocked]);
  state.character.gold -= preset.signing_fee;
  const unit: Unit = {
    id: state.nextEntityId++,
    name: preset.name,
    kind: { type: 'mercenary' },
    stats: structuredClone(preset.stats),
    hp: preset.stats.max_hp,
    status: 'ready',
    morale: 70,
    wage: preset.wage,
  };
  // The mock hires everyone at rare with four points to spend, so the allocation can be tried on a mock world.
  withUnitSheet(unit, 'rare', { str: 8, vit: 8, agi: 4, int: 0 }, 4);
  withJob(unit, state.character.gold);
  state.units.push(unit);
  confirm(
    state,
    { kind: 'unit_recruited', payload: { unit, signing_fee: preset.signing_fee } },
    `${withObject(preset.name)} 고용했다.`,
  );
  return accept(state, null, 0);
}

export function dismissUnit({ state }: Ctx, id: string | undefined): MockResponse {
  const index = state.units.findIndex((u) => String(u.id) === id);
  const unit = state.units[index];
  if (!unit) return reject(state, 'TARGET_NOT_FOUND', '부대에 그런 유닛이 없다.');
  if (unit.kind.type !== 'mercenary') {
    return reject(state, 'INVALID_ACTION', '용병만 해고할 수 있다.');
  }
  state.units.splice(index, 1);
  confirm(
    state,
    { kind: 'unit_dismissed', payload: { unit_id: unit.id } },
    `${withObject(unit.name)} 내보냈다.`,
  );
  return accept(state, null, 0);
}
