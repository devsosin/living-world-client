import type { WorldView } from '@/domain/world';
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
      kingdom: true,
      area: [{ x: [0, 30], y: [64, 99] }],
    },
    {
      id: 'north_woods',
      name: '북쪽 숲 지대',
      danger: 2,
      contested: false,
      area: [{ x: [0, 30], y: [0, 63] }],
    },
    {
      id: 'gray_borderlands',
      name: '회색 협곡 지대',
      danger: 4,
      contested: true,
      area: [{ x: [31, 99], y: [0, 58] }],
    },
    {
      id: 'east_trade_region',
      name: '동부 교역로 지대',
      danger: 2,
      contested: false,
      area: [{ x: [31, 99], y: [59, 99] }],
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
        y: 60,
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
        x: 24,
        y: 53,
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
        x: 32,
        y: 55,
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
        x: 34,
        y: 52,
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
        x: 40,
        y: 66,
      },
    },
  ],
  routes: [
    {
      id: 'gate_north_forest',
      a: 'gate',
      b: 'north_forest',
      danger: 2,
      blocked: false,
    },
    {
      id: 'gate_east_road',
      a: 'gate',
      b: 'east_trade_road',
      danger: 2,
      blocked: false,
    },
    {
      id: 'north_forest_watchtower',
      a: 'north_forest',
      b: 'ruined_watchtower',
      danger: 2,
      blocked: false,
    },
    {
      id: 'north_forest_gorge',
      a: 'north_forest',
      b: 'gray_gorge',
      danger: 4,
      blocked: false,
    },
    {
      id: 'east_road_gorge',
      a: 'east_trade_road',
      b: 'gray_gorge',
      danger: 4,
      blocked: false,
    },
    {
      id: 'gorge_redfang_camp',
      a: 'gray_gorge',
      b: 'redfang_camp',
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
  stamina: { current: 80, max: 100 },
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

/** Factions, territories and events of the mock world (same shape as the server's `world_view` fixture). */
export const MOCK_WORLD: WorldView = {
  factions: [
    {
      id: 'arden_kingdom',
      name: '아르덴 왕국',
      food: 800,
      troops: 600,
      diplomacy: { merchant_league: 'peace', redfang_orcs: 'tension' },
    },
    {
      id: 'redfang_orcs',
      name: '붉은엄니 부족',
      food: 150,
      troops: 400,
      diplomacy: { arden_kingdom: 'tension', merchant_league: 'tension' },
    },
    {
      id: 'merchant_league',
      name: '상인 연합',
      food: 500,
      troops: 120,
      diplomacy: { arden_kingdom: 'peace', redfang_orcs: 'tension' },
    },
  ],
  territories: [
    {
      region_id: 'arden_kingdom',
      controller: 'arden_kingdom',
      stability: 80,
      contested: false,
      garrison: 120,
    },
    {
      region_id: 'gray_borderlands',
      controller: 'redfang_orcs',
      stability: 45,
      contested: true,
      garrison: 150,
    },
  ],
  events: [
    {
      id: 'evt_1',
      template: 'orc_food_shortage',
      state: 'active',
      region_id: 'gray_borderlands',
      factions: ['redfang_orcs', 'arden_kingdom'],
      title: '오크 식량난',
      deadline_game_seconds: 63500000,
      progress: 0.25,
      my_contribution: { amount: 10 },
    },
    {
      id: 'evt_2',
      template: 'border_skirmish',
      state: 'proposed',
      region_id: 'north_woods',
      factions: ['arden_kingdom'],
      title: '북쪽 숲 소규모 교전',
      deadline_game_seconds: 63600000,
      progress: 0.0,
      my_contribution: null,
    },
  ],
  wars: [
    {
      event_id: 'evt_3',
      region_id: 'gray_borderlands',
      attacker: 'redfang_orcs',
      defender: 'arden_kingdom',
      front: 0.5,
      site: {
        entry: { x: 46, y: 44 },
        stronghold: { x: 34, y: 52 },
        front_point: { x: 40, y: 48 },
        skirmish_range_km: 0.5,
      },
      phase: 1,
      next_phase_at_seconds: 63400000,
      slots_left: 3,
    },
  ],
};
