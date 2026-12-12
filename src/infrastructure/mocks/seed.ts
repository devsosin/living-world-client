import type { Character } from '@/domain/character';
import type { GameMap } from '@/domain/map';
import { MOCK_TERRAIN } from './path/mockTerrain';
import type { Stats } from '@/domain/stats';

/** Mock data mirrors the server's `static_world.json` (names and numbers are design hypotheses). */
export const START_LOCATION = 'gate';
export const START_GAME_SECONDS = 63189600;
export const TIME_SCALE = 6;

export const MOCK_MAP: GameMap = {
  terrain: MOCK_TERRAIN,
  regions: [
    {
      id: 'arden_kingdom',
      name: '아르덴 왕국',
      danger: 1,
      contested: false,
    },
    {
      id: 'north_woods',
      name: '북쪽 숲 지대',
      danger: 2,
      contested: false,
    },
    {
      id: 'gray_borderlands',
      name: '회색 협곡 지대',
      danger: 4,
      contested: true,
    },
    {
      id: 'east_trade_region',
      name: '동부 교역로 지대',
      danger: 2,
      contested: false,
    },
  ],
  locations: [
    {
      id: 'gate',
      name: '아르덴 성문',
      region: 'arden_kingdom',
      kind: 'settlement',
      danger: 1,
      encounter_table: null,
      point: {
        x: 30,
        y: 70,
      },
    },
    {
      id: 'north_forest',
      name: '북쪽 숲',
      region: 'north_woods',
      kind: 'wilderness',
      danger: 2,
      encounter_table: 'north_forest_table',
      point: {
        x: 30,
        y: 35,
      },
    },
    {
      id: 'ruined_watchtower',
      name: '무너진 망루',
      region: 'north_woods',
      kind: 'wilderness',
      danger: 2,
      encounter_table: 'north_forest_table',
      point: {
        x: 10,
        y: 18,
      },
    },
    {
      id: 'gray_gorge',
      name: '회색 협곡',
      region: 'gray_borderlands',
      kind: 'wilderness',
      danger: 4,
      encounter_table: 'gray_gorge_table',
      point: {
        x: 60,
        y: 20,
      },
    },
    {
      id: 'redfang_camp',
      name: '붉은엄니 야영지',
      region: 'gray_borderlands',
      kind: 'stronghold',
      danger: 4,
      encounter_table: 'gray_gorge_table',
      point: {
        x: 88,
        y: 8,
      },
    },
    {
      id: 'east_trade_road',
      name: '동부 교역로',
      region: 'east_trade_region',
      kind: 'trade_road',
      danger: 2,
      encounter_table: 'east_road_table',
      point: {
        x: 72,
        y: 68,
      },
    },
  ],
  routes: [
    {
      id: 'gate_north_forest',
      a: 'gate',
      b: 'north_forest',
      distance_km: 3,
      duration_minutes: 30,
      danger: 2,
      blocked: false,
    },
    {
      id: 'gate_east_road',
      a: 'gate',
      b: 'east_trade_road',
      distance_km: 6,
      duration_minutes: 60,
      danger: 2,
      blocked: false,
    },
    {
      id: 'north_forest_watchtower',
      a: 'north_forest',
      b: 'ruined_watchtower',
      distance_km: 4,
      duration_minutes: 45,
      danger: 2,
      blocked: false,
    },
    {
      id: 'north_forest_gorge',
      a: 'north_forest',
      b: 'gray_gorge',
      distance_km: 7,
      duration_minutes: 90,
      danger: 4,
      blocked: false,
    },
    {
      id: 'east_road_gorge',
      a: 'east_trade_road',
      b: 'gray_gorge',
      distance_km: 8,
      duration_minutes: 120,
      danger: 4,
      blocked: false,
    },
    {
      id: 'gorge_redfang_camp',
      a: 'gray_gorge',
      b: 'redfang_camp',
      distance_km: 5,
      duration_minutes: 60,
      danger: 4,
      blocked: false,
    },
  ],
};

export const INITIAL_CHARACTER: Character = {
  id: 1,
  name: '레온',
  job: 'adventurer',
  level: 4,
  exp: 520,
  hp: 82,
  mp: 30,
  stats: {
    max_hp: 100,
    max_mp: 40,
    attack: 14,
    defense: 7,
    accuracy: 8,
    evasion: 6,
  },
  gold: 120,
  food: 24,
  taming: 3,
  position: {
    type: 'at_node',
    location: 'gate',
  },
  skills: ['taming', 'fireball'],
  inventory: {
    stacks: [
      {
        item: 'healing_herb',
        count: 3,
      },
    ],
  },
};

export interface MockSpecies {
  name: string;
  capturable: boolean;
  stats: Stats;
}

export const SPECIES: Record<string, MockSpecies> = {
  wolf: {
    name: '늑대',
    capturable: true,
    stats: {
      max_hp: 40,
      max_mp: 0,
      attack: 9,
      defense: 3,
      accuracy: 6,
      evasion: 6,
    },
  },
  forest_boar: {
    name: '숲멧돼지',
    capturable: true,
    stats: {
      max_hp: 55,
      max_mp: 0,
      attack: 10,
      defense: 5,
      accuracy: 4,
      evasion: 2,
    },
  },
  orc_scout: {
    name: '오크 정찰병',
    capturable: false,
    stats: {
      max_hp: 70,
      max_mp: 0,
      attack: 12,
      defense: 6,
      accuracy: 7,
      evasion: 4,
    },
  },
};

/** Arriving at a location with an encounter table always meets its first entry (deterministic). */
export const ENCOUNTER_AT: Record<string, string> = {
  north_forest: 'wolf',
  ruined_watchtower: 'wolf',
  gray_gorge: 'orc_scout',
  redfang_camp: 'orc_scout',
  east_trade_road: 'forest_boar',
};
