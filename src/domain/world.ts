import type { MapPoint } from './map';
import type { GameSeconds, RegionId } from './types';

/**
 * PHASE 1 world state (server PR #81·#82, `docs/design/15` "PHASE 1 계약"). The client only
 * shows what the server sent; every enum-like field is a plain `string` on the wire so a value
 * added later never breaks decoding — use the label helpers, which fall back to the raw value.
 */

export type FactionId = string;

/** `peace` · `tension` today; unknown values are shown as sent. */
export type DiplomacyStance = string;

export interface Faction {
  id: FactionId;
  name: string;
  food: number;
  troops: number;
  /** Stance toward other factions by id. */
  diplomacy: Record<FactionId, DiplomacyStance>;
}

export interface Territory {
  region_id: RegionId;
  controller: FactionId;
  stability: number;
  contested: boolean;
  garrison: number;
}

/** `proposed` · `active` · `resolved` (unknown values possible). */
export type IncidentState = string;

/** A world event as the server lists it (`world.events[]`, `payload.event`). Named `Incident` to keep `WorldEvent` for the confirmed event stream. */
export interface Incident {
  id: string;
  template: string;
  state: IncidentState;
  region_id: RegionId;
  factions: FactionId[];
  title: string;
  deadline_game_seconds: GameSeconds;
  /** 0..1. */
  progress: number;
  /** Null until the player has contributed. */
  my_contribution: { amount: number } | null;
  /** Where the event sits on the map (design/40 3.2): the region's stronghold and an icon key `event_<template>`. Absent: the region has no place, or an older server. */
  site?: { point: MapPoint; icon: string };
}

/**
 * Where a border war is fought (km coordinates): `front_point` lies on the line `entry` → `stronghold`, and skirmishes
 * happen within `skirmish_range_km` of it. Absent when the region has no entry data (the war is only reported).
 */
export interface WarSite {
  entry: MapPoint;
  stronghold: MapPoint;
  front_point: MapPoint;
  skirmish_range_km: number;
}

/** A running border war (`world.wars[]`, server #561): the state the map's front layer draws. */
export interface WarFront {
  event_id: string;
  region_id: RegionId;
  /** `war_report.sides[0]`. */
  attacker: FactionId;
  /** `war_report.sides[1]`. */
  defender: FactionId;
  /** 0..1, the attacker's share of the front (same meaning as `war_report.front`). */
  front: number;
  site?: WarSite;
  /** Phases resolved so far. */
  phase: number;
  next_phase_at_seconds: GameSeconds;
  /** Skirmish slots left this phase; 0 means "접전 중". */
  slots_left: number;
}

export interface WorldView {
  factions: Faction[];
  territories: Territory[];
  events: Incident[];
  /** Running border wars; absent on older servers. */
  wars?: WarFront[];
}

/** `success` · `failure` · `expired` today. */
export type IncidentOutcome = string;

export interface WarSide {
  faction: FactionId;
  troops: number;
  /** 0..100. */
  morale: number;
  losses: number;
}

/** `war_report` payload; `outcome` only when `status` is `ended`. */
export interface WarReport {
  event_id: string;
  phase: number;
  sides: WarSide[];
  /** 0..1 share of the front held by `sides[0]`, which is always the attacker (server PR #108). */
  front: number;
  /** Map point of the front for this report (km); absent without entry data. */
  front_point?: MapPoint;
  /** Skirmish slots open next phase; absent once the war ended. */
  skirmish_slots?: number;
  status: 'ongoing' | 'ended' | (string & Record<never, never>);
  outcome?: string;
}

export interface TerritoryChange {
  region_id: RegionId;
  from: FactionId;
  to: FactionId;
  /** Id of the event that caused it. */
  cause: string;
}

/** Contribution kinds for `contribute_event` (`supply` in the fixture; unknown kinds are the server's to reject). */
export type ContributionKind = 'supply' | (string & Record<never, never>);

const STANCE_LABELS: Record<string, string> = { peace: '평화', tension: '긴장', war: '전쟁' };

export function stanceLabel(stance: DiplomacyStance): string {
  return STANCE_LABELS[stance] ?? stance;
}

const OUTCOME_LABELS: Record<string, string> = {
  success: '성공',
  failure: '실패',
  expired: '기한 만료',
};

export function outcomeLabel(outcome: IncidentOutcome): string {
  return OUTCOME_LABELS[outcome] ?? outcome;
}

/** Events the player can still act on. */
export const isIncidentActive = (e: Incident): boolean => e.state === 'active';

export interface ContributionOption {
  kind: ContributionKind;
  label: string;
}

/** `kind`s the server confirmed for `contribute_event`; 토벌 is not an action (a battle win in the event's region counts). */
export const CONTRIBUTION_OPTIONS: readonly ContributionOption[] = [
  { kind: 'supply', label: '보급' },
  { kind: 'scout', label: '정찰' },
];

/** Amounts offered per contribution; costs and effects are the server's to decide. */
export const CONTRIBUTION_AMOUNTS: readonly number[] = [10, 20, 50];

export const CONTRIBUTION_HUNT_NOTE = '토벌: 이 지역에서 전투에 이기면 기여로 기록됩니다.';
