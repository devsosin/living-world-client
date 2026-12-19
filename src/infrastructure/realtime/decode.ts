import type { CatchUp, CatchUpHighlight, WorldEvent } from '@/domain/events';
import type { ChatMessage } from '@/domain/chat';
import type { Nearby } from '@/domain/nearby';
import { decodeChatMessage } from '@/infrastructure/http/decodeChat';
import { decodeNearby } from '@/infrastructure/http/decode';
import type { WorldSnapshot } from '@/domain/snapshot';
import { decodeBattleEnd, decodeBattleMessage, isBattleStart } from './decodeBattle';
import type { BattleMessage } from '@/domain/battle';
import { SESSION_REPLACED_FRAME_KIND, SNAPSHOT_FRAME_KIND, snapshotFromFrame } from './protocol';

/** A parsed server frame, classified at the boundary. Anything else is `ignored`. */
export type ServerMessage =
  | { type: 'event'; event: WorldEvent }
  | { type: 'snapshot'; snapshot: WorldSnapshot }
  | { type: 'battle'; message: BattleMessage }
  /** `nearby_updated`: no seq, no state_version, not replayed (recovered from a snapshot). */
  | { type: 'nearby'; nearby: Nearby }
  /** `chat_message`: no seq, not replayed (missed lines come from `GET /chat`). */
  | { type: 'chat'; message: ChatMessage }
  /** Another tab/device took over this character's connection. */
  | { type: 'replaced' }
  | { type: 'ignored'; reason: string };

const EVENT_KINDS = new Set([
  'move_started',
  'move_completed',
  'move_cancelled',
  'encounter_started',
  'unit_enlisted',
  'state_changed',
  'battle_started',
  'battle_ended',
  'world_event_started',
  'world_event_updated',
  'world_event_resolved',
  'territory_changed',
  'war_report',
  'move_mode_changed',
  'chief_action',
  'rest_started',
  'rest_ended',
  'move_paused',
  'narration',
  'catch_up_completed',
  'staging_updated',
  // PHASE 2
  'item_gained',
  'key_item_removed',
  'loot_pending',
  'loot_discarded',
  'equipment_changed',
  'item_used',
  'skill_discovered',
  'skill_seen',
  'skill_learned',
  'skill_mastery_up',
  'weapon_proficiency_up',
  'starting_weapon_chosen',
  'class_chosen',
  'class_advanced',
  'dialogue_line',
  'dialogue_ended',
  'class_offer_available',
  'class_offer_withdrawn',
  'npc_event_completed',
  'trail_progressed',
  'place_discovered',
  'special_action_offered',
  'exploration_hint',
  'dungeon_entered',
  'dungeon_room_entered',
  'dungeon_room_resolved',
  'dungeon_cleared',
  'dungeon_failed',
  'dungeon_left',
  'shop_traded',
  'upkeep_settled',
  'unit_morale_changed',
  'unit_deserted',
  'leadership_tier_changed',
  'unit_recruited',
  'unit_dismissed',
  // tamed-monster growth
  'unit_xp_gained',
  'unit_level_up',
  'unit_skill_unlocked',
  'bond_changed',
  // stats (design/33)
  'stat_points_gained',
  'stat_allocated',
  'stat_trained',
  'training_progress',
  'training_hint',
  'npc_bond_changed',
  'training_window_closed',
  'quest_accepted',
  'quest_progressed',
  'quest_completed',
  'passive_level_up',
  'unit_stat_allocated',
  'unit_promoted',
]);
const NEARBY_FRAME_KIND = 'nearby_updated';
const CHAT_FRAME_KIND = 'chat_message';
const BATTLE_KINDS = new Set(['battle_frame', 'battle_delta', 'battle_snapshot']);

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const isSeq = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v) && v >= 0;

/** Parses one text frame. Never throws: malformed frames are reported as `ignored`. */
export function decodeServerMessage(raw: unknown): ServerMessage {
  if (typeof raw !== 'string') return { type: 'ignored', reason: 'not a text frame' };
  let body: unknown;
  try {
    body = JSON.parse(raw);
  } catch {
    return { type: 'ignored', reason: 'invalid JSON' };
  }
  if (!isObject(body) || typeof body.kind !== 'string') {
    return { type: 'ignored', reason: 'missing kind' };
  }
  const { kind } = body;
  if (BATTLE_KINDS.has(kind)) {
    const message = decodeBattleMessage(body);
    return message ? { type: 'battle', message } : { type: 'ignored', reason: `malformed ${kind}` };
  }
  if (kind === NEARBY_FRAME_KIND) {
    const nearby = decodeNearby(body.payload);
    return nearby
      ? { type: 'nearby', nearby }
      : { type: 'ignored', reason: 'malformed nearby_updated' };
  }
  if (kind === CHAT_FRAME_KIND) {
    const message = decodeChatMessage(body.payload);
    return message
      ? { type: 'chat', message }
      : { type: 'ignored', reason: 'malformed chat_message' };
  }
  if (kind === SESSION_REPLACED_FRAME_KIND) return { type: 'replaced' };
  if (kind === SNAPSHOT_FRAME_KIND) {
    try {
      return { type: 'snapshot', snapshot: snapshotFromFrame(body) };
    } catch {
      return { type: 'ignored', reason: 'invalid snapshot' };
    }
  }
  if (EVENT_KINDS.has(kind)) {
    const event = decodeEvent(body);
    return event
      ? { type: 'event', event }
      : { type: 'ignored', reason: `malformed ${kind} event` };
  }
  return { type: 'ignored', reason: `unknown kind ${kind}` };
}

/** One confirmed event in the shared envelope (WebSocket frame or `GET /events` item); null if malformed. */
export function decodeEvent(body: unknown): WorldEvent | null {
  if (!isObject(body) || typeof body.kind !== 'string' || !EVENT_KINDS.has(body.kind)) return null;
  if (
    !isSeq(body.seq) ||
    // narration and catch-up summaries do not bump state_version, so it is not required there
    // dialogue lines are read-only too (design/15): they do not bump it
    (body.kind !== 'narration' &&
      body.kind !== 'catch_up_completed' &&
      body.kind !== 'dialogue_line' &&
      body.kind !== 'dialogue_ended' &&
      body.kind !== 'staging_updated' &&
      !isSeq(body.state_version)) ||
    !isObject(body.payload) ||
    typeof body.text !== 'string' ||
    (body.kind === 'staging_updated' && !hasStagingShape(body.payload)) ||
    (body.kind === 'battle_started' && !isBattleStart(body.payload)) ||
    !hasDialogueShape(body.kind, body.payload)
  ) {
    return null;
  }
  if (body.kind === 'catch_up_completed') {
    const payload = decodeCatchUp(body.payload);
    return payload ? ({ ...body, payload } as unknown as WorldEvent) : null;
  }
  if (body.kind === 'battle_ended') {
    const payload = decodeBattleEnd(body.payload);
    return payload ? ({ ...body, payload } as unknown as WorldEvent) : null;
  }
  return body as unknown as WorldEvent;
}

/** `staging_updated` names the event (`event_seq`) and carries the new staged text. */
function hasStagingShape(p: Record<string, unknown>): boolean {
  return (
    isSeq(p.event_seq) && isObject(p.staging) && isStr(p.staging.text) && isStr(p.staging.source)
  );
}

const isStr = (v: unknown): v is string => typeof v === 'string';

/** Dialogue and class-offer payloads (design/15): a frame missing what the UI needs is dropped. */
function hasDialogueShape(kind: string, p: Record<string, unknown>): boolean {
  switch (kind) {
    case 'dialogue_line':
      return (
        isStr(p.dialogue_id) &&
        isStr(p.npc_id) &&
        isObject(p.line) &&
        isStr(p.line.text) &&
        Array.isArray(p.choices) &&
        p.choices.every((c) => isObject(c) && isStr(c.choice_id) && isStr(c.label))
      );
    case 'dialogue_ended':
      return isStr(p.dialogue_id);
    case 'class_offer_available':
      return isStr(p.offer_id) && isStr(p.class_id) && isStr(p.text);
    case 'class_offer_withdrawn':
      return isStr(p.offer_id);
    default:
      return true;
  }
}

/** Summary payload; malformed highlight items are dropped, a missing list is empty. Null if unusable. */
function decodeCatchUp(p: Record<string, unknown>): CatchUp | null {
  if (typeof p.away_game_seconds !== 'number' || !Number.isFinite(p.away_game_seconds)) return null;
  const items = Array.isArray(p.highlights) ? (p.highlights as unknown[]) : [];
  const highlights = items.filter(
    (h): h is CatchUpHighlight =>
      isObject(h) && typeof h.text === 'string' && typeof h.importance === 'number',
  );
  return {
    reason: typeof p.reason === 'string' ? p.reason : 'reconnect',
    away_game_seconds: p.away_game_seconds,
    from_seq: isSeq(p.from_seq) ? p.from_seq : 0,
    highlights: highlights.map((h) => ({
      ...h,
      kind: typeof h.kind === 'string' ? h.kind : 'other',
    })),
    ...(typeof p.omitted === 'number' ? { omitted: p.omitted } : {}),
  };
}
