import type { Character } from '@/domain/character';
import type { ClassOffer } from '@/domain/dialogue';
import type { PendingLootEntry } from '@/domain/items';
import type { QuestView } from '@/domain/quest';
import type { DungeonRun } from '@/domain/places';
import type { SkillDef } from '@/domain/skills';
import { itemDef } from './catalog';
import type { MockDialogue } from './dialogue';

/** `default`: an adventurer who already carries a sword (PHASE 0/1 flows unchanged). `fresh`: before the starting-weapon choice. */
export type Scenario = 'default' | 'fresh';

export const BAG_CAPACITY = 24;

/** Server-side PHASE 2 state that does not live in `character`. */
export interface P2State {
  scenario: Scenario;
  /** Discovered skills only; the snapshot catalog is built from this. */
  discoveredSkills: SkillDef[];
  pendingLoot: PendingLootEntry[];
  dungeon: DungeonRun | null;
  trapResolved: boolean;
  /** Dungeon id → game second its entrance reopens. */
  cooldowns: Record<string, number>;
  /** The open NPC conversation, if any (design/15). */
  dialogue: MockDialogue | null;
  dialogueSeq: number;
  /** Ids of conversations already closed (a repeated `dialogue_end` gets the same answer). */
  closedDialogues: string[];
  /** Open class offers (no expiry). */
  offers: ClassOffer[];
  /** Quests held (mock: a part-time job the gate captain hands out, with a daily limit). */
  quests: QuestView[];
  /** Locked classes the snapshot lists as "???". */
}

export function createP2(scenario: Scenario): P2State {
  return {
    scenario,
    discoveredSkills: [],
    pendingLoot: [],
    dungeon: null,
    trapResolved: false,
    cooldowns: {},
    dialogue: null,
    dialogueSeq: 0,
    closedDialogues: [],
    offers: [],
    quests: [],
  };
}

/** Adds the PHASE 2 character fields on top of the PHASE 1 mock character. */
export function withPhase2(base: Character, scenario: Scenario): Character {
  const stacks =
    scenario === 'fresh'
      ? [{ item: 'healing_herb', count: 3 }]
      : [
          { item: 'healing_herb', count: 3 },
          { item: 'health_potion', count: 2 },
          { item: 'wolf_pelt', count: 7 },
          { item: 'iron_sword', count: 1 },
          { item: 'leather_armor', count: 1 },
          { item: 'copper_ring', count: 1 },
          { item: 'chain_mail', count: 1 },
          { item: 'witch_staff', count: 1 },
        ];
  const c: Character = { ...base, inventory: { capacity: BAG_CAPACITY, stacks } };
  if (scenario === 'fresh') {
    return {
      ...c,
      starting_weapon_chosen: false,
      starting_weapon_options: ['worn_sword', 'apprentice_staff', 'dagger', 'hunting_bow'].map(
        (item) => ({ item, weapon_type: itemDef(item)!.weapon_type! }),
      ),
      weapon_proficiency: [],
      equipment: { weapon: null, armor: null, accessory_1: null, accessory_2: null },
      skill_progress: [],
    };
  }
  return {
    ...c,
    starting_weapon_chosen: true,
    weapon_proficiency: [{ weapon_type: 'sword', level: 1, progress: 0.2 }],
    equipment: { weapon: 'worn_sword', armor: null, accessory_1: null, accessory_2: null },
    skill_progress: [],
  };
}
