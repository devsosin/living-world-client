import type { ActionId } from './actions';
import type { Army, PendingTamed, Tactic } from './army';
import type { Character } from './character';
import type { Formation } from './formation';
import type { Catalog, PendingLootEntry } from './items';
import type { DungeonEntrance, DungeonRun, Places, Shop, Tavern } from './places';
import type { WorldClock } from './clock';
import type { GameMap } from './map';
import type { ClassOffer, NpcHere, OpenDialogue } from './dialogue';
import type { QuestView } from './quest';
import type { AiState } from './ai';
import type { Nearby } from './nearby';
import type { Party, PartyInvite, PlayerView } from './party';
import type { WorldView } from './world';
import type { Encounter, Movement } from './movement';
import type { PausedMove, Rest } from './rest';
import type { Exploration, SpecialAction } from './specialActions';
import type { EventSeq, StateVersion } from './types';

/** Full confirmed world state for this player (`GET /worlds/{id}/snapshot`). */
export interface WorldSnapshot {
  /** Last event sequence included in this snapshot. */
  seq: EventSeq;
  state_version: StateVersion;
  clock: WorldClock;
  /** False while the operator has paused the world; absent on older servers = running. */
  clock_running?: boolean;
  map: GameMap;
  character: Character;
  army: Army;
  /** Captures waiting for a decision; empty when the field is absent (pre-PR #27 servers). */
  pending_tamed: PendingTamed;
  tactic: Tactic;
  /** Battle placement grid and the saved cells (design/28); absent on servers without it. */
  formation?: Formation;
  /** Null when not moving. */
  movement: Movement | null;
  /** Null when not in an encounter. */
  encounter: Encounter | null;
  /** Null/absent unless resting (HP/MP in `character` rise per snapshot). */
  rest?: Rest | null;
  /** Null/absent unless a move was stopped after a battle and awaits the player's choice. */
  paused_move?: PausedMove | null;
  available_actions: ActionId[];
  /** PHASE 1 factions, territories and world events; absent on older servers. */
  world?: WorldView;
  /** PHASE 1 surroundings; replaced by `nearby_updated` without bumping `seq`/`state_version`. */
  nearby?: Nearby;
  /** Codex discovery revision; when it changes the codex lists are read again. Absent on old servers. */
  codex_rev?: number;
  /** PHASE 2: definitions of the items and the discovered skills the client may name. */
  catalog?: Catalog;
  pending_loot?: PendingLootEntry[];
  places?: Places;
  /** Null/absent unless inside a dungeon. */
  dungeon?: DungeonRun | null;
  dungeon_entrances?: DungeonEntrance[];
  /** Present only where there is a shop / tavern. */
  shop?: Shop | null;
  tavern?: Tavern | null;
  /** Server-marked special actions (design/29); omitted when empty, then the action panel is hidden. */
  special_actions?: SpecialAction[];
  /** Automatic discovery hint for the current area; omitted when none. */
  exploration?: Exploration;
  /** NPCs where the character stands (design/15); absent on servers without dialogue. */
  npcs_here?: NpcHere[];
  /** The open NPC conversation, if any (server snapshot restores it on reload). */
  dialogue?: OpenDialogue | null;
  /** Quests the character holds (server SRV-178); absent = none. */
  quests?: QuestView[];
  /** Open class offers; no time limit, gone only when the server removes them. Absent = none. */
  class_offers?: ClassOffer[];
  /** PHASE 4 party (exact member values for members only, D-191); absent/null = in no party. */
  party?: Party | null;
  /** Invites this character received and has not answered; absent = none. */
  party_invites?: PartyInvite[];
  /** Other players this character may see: party members exactly, others in range coarsely (D-191); absent = none or an older server. */
  players?: PlayerView[];
  /** PHASE 3 AI mode/health; absent = AI off. */
  ai?: AiState;
}
