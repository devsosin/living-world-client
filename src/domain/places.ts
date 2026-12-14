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
  /** `trap` · `battle` · `rest` · `boss` · `treasure`; unknown values possible. */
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

export interface TavernCandidate {
  id: string;
  name: string;
  stats: Stats;
  wage: number;
  signing_fee: number;
  required_level: number;
}

export interface Tavern {
  candidates: TavernCandidate[];
}

export type TrapChoice = 'attempt' | 'avoid' | string;
export type BulkFilter = 'materials' | string;
