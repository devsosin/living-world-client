import type { WorldMap } from '@/domain/map';

/** Fixed, deterministic mock world: a start town and two outlying places. */
export const START_LOCATION_ID = 'start_town';
export const SLOT_CAPACITY = 8;
export const TIME_SCALE = 6;
export const BASE_GAME_S = 12 * 86_400 + 8 * 3_600;

export const MOCK_MAP: WorldMap = {
  locations: [
    { id: 'start_town', name: '시작 마을', x: 20, y: 60 },
    { id: 'north_forest', name: '북쪽 숲', x: 50, y: 20 },
    { id: 'gray_pass', name: '회색 고개', x: 80, y: 50 },
  ],
  routes: [
    // 30 game minutes = 5 real minutes at 6x.
    { id: 'town_forest', from_id: 'start_town', to_id: 'north_forest', cost_game_s: 1_800 },
    { id: 'forest_pass', from_id: 'north_forest', to_id: 'gray_pass', cost_game_s: 3_600 },
  ],
};

export interface EncounterSpawn {
  species_id: string;
  name: string;
  tameable: boolean;
}

/** Arriving at a location always meets the same creature (deterministic). */
export const ENCOUNTER_AT: Record<string, EncounterSpawn> = {
  north_forest: { species_id: 'wolf', name: '늑대', tameable: true },
  gray_pass: { species_id: 'orc_scout', name: '오크 정찰병', tameable: false },
};
