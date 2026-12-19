import { rewardLines } from './rewards';
import type { EntityId } from '../types';
import type {
  BattleFrame,
  BattleStartInfo,
  BattleUnitInfo,
  PartyContribution,
  MemberOutcome,
  PartyEnd,
  UnitState,
} from './types';

/**
 * Joint battle (D-188): several player characters in one battle. The server sends every allied
 * unit with its `owner` (a character id) and gives each member only their own `available_actions`;
 * the view only has to tell "mine" from "a party member's". Pure display rules, nothing is decided here.
 */

/** More than one player character in the fight (a one-player fight has no `owner`). */
export const isJointBattle = (start: BattleStartInfo): boolean =>
  start.units.filter((u) => u.is_player).length > 1;

/**
 * The viewer's own player unit. Without a known viewer (or an owner that matches no one) it falls
 * back to the first player unit, which is the one-player behaviour.
 */
export function playerUnitOf(
  start: BattleStartInfo,
  me?: EntityId | null,
): BattleUnitInfo | undefined {
  const players = start.units.filter((u) => u.is_player);
  return (
    (me === undefined || me === null ? undefined : players.find((u) => u.owner === me)) ??
    players.find((u) => u.owner === undefined) ??
    players[0]
  );
}

/** Player units of the other members (in a one-player fight: none). */
export function partnerUnits(start: BattleStartInfo, me?: EntityId | null): BattleUnitInfo[] {
  const mine = playerUnitOf(start, me);
  return start.units.filter((u) => u.is_player && u.side === 'allied' && u.id !== mine?.id);
}

/** What a unit is doing, for the roster; `defeated`/`withdrawn`/`fleeing` mean the member is out or leaving. */
export const ACTION_LABEL: Record<UnitState, string> = {
  idle: '대기',
  moving: '이동 중',
  attacking: '공격 중',
  casting: '시전 중',
  defeated: '쓰러짐',
  fleeing: '도주 중',
  withdrawn: '이탈',
};

/** The member can no longer act in this battle. */
export const isOut = (state: UnitState | undefined): boolean =>
  state === 'defeated' || state === 'withdrawn';

export interface RosterMember {
  /** The member's player unit. */
  unitId: EntityId;
  /** Character id (`owner`). */
  character: EntityId | undefined;
  name: string;
  mine: boolean;
  hp: number;
  maxHp: number;
  state: UnitState;
  /** Skill id the member used this tick, if any. */
  skill: string | null;
  out: boolean;
  /** The server is playing this member's unit. */
  autopilot: boolean;
}

/**
 * One row per player character, the viewer first. `nameOf` gives the unit's display name. Built from
 * the newest frame only, so it changes once per server frame.
 */
export function jointRoster(
  start: BattleStartInfo,
  frame: BattleFrame | null,
  me: EntityId | null | undefined,
  nameOf: (u: BattleUnitInfo) => string,
): RosterMember[] {
  const mine = playerUnitOf(start, me);
  const byId = new Map((frame?.units ?? []).map((u) => [u.id, u]));
  const skills = new Map<EntityId, string>();
  for (const e of frame?.events ?? []) {
    if (e.type === 'skill_used') skills.set(e.unit, e.skill);
  }
  const rows = start.units
    .filter((u) => u.is_player && u.side === 'allied')
    .map<RosterMember>((u) => {
      const fu = byId.get(u.id);
      const state: UnitState = fu?.state ?? 'idle';
      return {
        unitId: u.id,
        character: u.owner,
        name: nameOf(u),
        mine: u.id === mine?.id,
        hp: fu?.hp ?? u.max_hp,
        maxHp: u.max_hp,
        state,
        skill: skills.get(u.id) ?? null,
        out: isOut(state) || (fu ? fu.hp <= 0 : false),
        autopilot: fu?.autopilot === true,
      };
    });
  return rows.sort((a, b) => Number(b.mine) - Number(a.mine));
}

export interface ContributionRow {
  character: EntityId;
  name: string;
  mine: boolean;
  participated: boolean;
  outcome: MemberOutcome | undefined;
  /** The member's own share as lines (empty when none was sent). */
  rewardLines: string[];
  dealt: number;
  taken: number;
  /** The party's largest values: the bars' full scale. */
  maxDealt: number;
  maxTaken: number;
}

/** Contribution rows, the viewer first, then by damage dealt. Bars are relative to the party's best. */
export function contributionRows(
  party: PartyEnd,
  me: EntityId | null | undefined,
  nameOf: (character: EntityId) => string,
  catalog?: { items: readonly { id: string; name: string }[] },
): ContributionRow[] {
  const maxDealt = Math.max(1, ...party.contributions.map((c) => c.damage_dealt));
  const maxTaken = Math.max(1, ...party.contributions.map((c) => c.damage_taken));
  const row = (c: PartyContribution): ContributionRow => ({
    character: c.character,
    name: nameOf(c.character),
    mine: c.character === me,
    participated: c.participated,
    outcome: c.outcome,
    rewardLines: c.reward ? rewardLines(c.reward, catalog) : [],
    dealt: c.damage_dealt,
    taken: c.damage_taken,
    maxDealt,
    maxTaken,
  });
  return party.contributions
    .map(row)
    .sort((a, b) => Number(b.mine) - Number(a.mine) || b.dealt - a.dealt);
}

/** The viewer's own share as lines ("경험치 +120", "골드 +30", "드롭: …"); zero amounts are left out. */
export function myRewardLines(
  party: PartyEnd,
  catalog?: { items: readonly { id: string; name: string }[] },
): string[] {
  return party.my_reward ? rewardLines(party.my_reward, catalog) : [];
}

export const OUTCOME_LABEL: Record<MemberOutcome, string> = {
  won: '승리',
  fled: '도주',
  fell: '쓰러짐',
  draw: '무승부',
};
