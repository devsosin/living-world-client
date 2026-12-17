import type { ItemStack } from './character';
import type { Bearing } from './nearby';
import type { MapPoint } from './map';
import type { Stats } from './stats';

export interface DiscoveredPlace {
  id: string;
  name: string;
  /** `dungeon` …; unknown values possible. */
  kind: string;
  point: MapPoint;
}

export interface TrailHint {
  bearing: Bearing;
  distance_km: number;
}

export interface Trail {
  trail_id: string;
  clues: number;
  needed: number;
  hint?: TrailHint;
}

export interface Places {
  discovered_places: DiscoveredPlace[];
  trails: Trail[];
}

export interface DungeonRoom {
  id: string;
  /** `combat` · `boss` · `trap` · `rest` · `treasure` · `unknown` (the server hides the kind of rooms not yet sensed); other values possible. */
  kind: string;
  text: string;
}

export interface DungeonChoice {
  room_id: string;
  kind: string;
  label: string;
}

export type DungeonStatus = 'active' | 'cleared' | 'failed' | 'abandoned';

export interface DungeonRun {
  dungeon_id: string;
  name: string;
  status: DungeonStatus;
  current_room: DungeonRoom;
  next_choices: DungeonChoice[];
  cleared_rooms: string[];
  rest_used: boolean;
}

export interface DungeonEntrance {
  dungeon_id: string;
  name: string;
  recommended_level: number;
  /** Game seconds; the entrance is closed until then. */
  cooldown_until_seconds?: number;
}

export interface ShopStock {
  item: string;
  price: number;
}

export interface Shop {
  shop_id: string;
  stock: ShopStock[];
  /** Share of an item's value paid when selling (default 0.40). */
  sell_rate: number;
}

/** Why a candidate cannot be hired right now; the server decides (level, then slots, then gold). */
export type RecruitBlock = 'level_too_low' | 'squad_full' | 'not_enough_gold';

export interface TavernCandidate {
  id: string;
  name: string;
  /** Placeholder values; the server no longer sends them (owner 2026-12-17 12:22), so nothing may depend on them. */
  stats?: Stats;
  /** Daily wage once hired. */
  wage: number;
  signing_fee: number;
  required_level: number;
  /** Absent = recruitable now. The client never works this out itself. */
  blocked?: RecruitBlock;
}

/**
 * Only while standing at a settlement with a tavern. A candidate's rarity and job are NOT shown
 * before hiring (owner decision 2026-12-17: gacha feel) and neither are any odds: the roll lives on
 * the server only, so neither is typed here.
 */
export interface Tavern {
  tavern_id: string;
  candidates: TavernCandidate[];
}

/** `attempt` tries to disarm it, `ignore` walks past (server: design/22). */
export type TrapChoice = 'attempt' | 'ignore';

/** What a finished run brought (`dungeon_cleared` / `dungeon_failed`); the server accumulates it. */
export interface DungeonSummary {
  rooms_cleared: number;
  exp: number;
  gold: number;
  items: ItemStack[];
  skill_changes: { skill: string; from: number; to: number }[];
  /** Clear only: the entrance is closed until this game second. */
  cooldown_until_seconds?: number;
}
export type BulkFilter = 'materials' | string;
