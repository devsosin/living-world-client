import type { BattleInputAccepted } from '@/domain/battle';
import { ERROR_STATUS, type ActionAccepted, type ApiErrorBody } from '@/domain/actions';
import type { AiProposals, AiStatus } from '@/domain/ai';
import type { ClassOffer, LockedClassOffer, NpcHere } from '@/domain/dialogue';
import type { Nearby, NearbyEntry } from '@/domain/nearby';
import type { PathPreview, PathView } from '@/domain/path';
import type { EventsPage } from '@/domain/events';
import { decodeEvent } from '@/infrastructure/realtime/decode';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { AllocationPreview } from '@/domain/stats';

/** Boundary checks: validate the fields the client relies on once, here, then trust the types. */

export class DecodeError extends Error {
  constructor(what: string) {
    super(`Unexpected server response: ${what}`);
    this.name = 'DecodeError';
  }
}

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

function need(ok: boolean, what: string): asserts ok {
  if (!ok) throw new DecodeError(what);
}

/** `GET /api/ai/status`: mode, breaker and budget are required; a missing layer table is empty. */
export function decodeAiStatus(body: unknown): AiStatus {
  need(isObject(body), 'ai status is not an object');
  need(typeof body.mode === 'string', 'ai.mode');
  need(typeof body.breaker === 'string', 'ai.breaker');
  need(
    isObject(body.budget) &&
      typeof body.budget.used === 'number' &&
      typeof body.budget.limit === 'number',
    'ai.budget',
  );
  return { ...body, by_layer: isObject(body.by_layer) ? body.by_layer : {} } as unknown as AiStatus;
}

export function decodeAiProposals(body: unknown): AiProposals {
  need(isObject(body) && Array.isArray(body.recent), 'ai proposals.recent');
  for (const r of body.recent) {
    need(
      isObject(r) &&
        typeof r.layer === 'string' &&
        typeof r.accepted === 'boolean' &&
        typeof r.source === 'string',
      'ai proposals.recent[]',
    );
  }
  return body as unknown as AiProposals;
}

const isNum = (v: unknown): v is number => typeof v === 'number' && Number.isFinite(v);

const isStatEntry = (v: unknown): boolean =>
  isObject(v) &&
  typeof v.id === 'string' &&
  isNum(v.total) &&
  isNum(v.base) &&
  isNum(v.growth) &&
  isNum(v.allocated) &&
  isNum(v.trained);

const isAttributeEntry = (v: unknown): boolean =>
  isObject(v) &&
  typeof v.id === 'string' &&
  isNum(v.value) &&
  Array.isArray(v.parts) &&
  v.parts.every((p) => isObject(p) && typeof p.source === 'string' && isNum(p.value));

const isPassive = (v: unknown): boolean =>
  isObject(v) && typeof v.id === 'string' && isNum(v.level) && isNum(v.progress);

const isTraining = (v: unknown): boolean =>
  isObject(v) &&
  typeof v.stat === 'string' &&
  isNum(v.progress) &&
  isNum(v.next_at) &&
  isNum(v.gained) &&
  isNum(v.cap) &&
  isNum(v.daily_left);

const isAutoTraining = (v: unknown): boolean =>
  isObject(v) &&
  (v.kind === 'dummy_melee' || v.kind === 'staff_dummy') &&
  isNum(v.hits) &&
  Array.isArray(v.gained);

/**
 * design/33 character fields. Each list drops entries missing a required field one by one; an
 * absent field stays absent (older servers). The server sends the base stats as `base_stats`
 * (`stats` stays the six-value object). Unknown attribute ids are kept; the screen ignores them.
 */
function decodeCharacterStats(c: Record<string, unknown>): Record<string, unknown> {
  const list = (v: unknown, ok: (e: unknown) => boolean, what: string) => {
    need(v === undefined || Array.isArray(v), what);
    return Array.isArray(v) ? v.filter(ok) : undefined;
  };
  const base_stats = list(c.base_stats, isStatEntry, 'character.base_stats');
  const attributes = list(c.attributes, isAttributeEntry, 'character.attributes');
  const passives = list(c.passives, isPassive, 'character.passives');
  const training = list(c.training, isTraining, 'character.training');
  need(c.auto_training === undefined || isAutoTraining(c.auto_training), 'character.auto_training');
  need(c.unspent_points === undefined || isNum(c.unspent_points), 'character.unspent_points');
  return {
    ...c,
    ...(base_stats ? { base_stats } : {}),
    ...(attributes ? { attributes } : {}),
    ...(passives ? { passives } : {}),
    ...(training ? { training } : {}),
  };
}

export function decodeSnapshot(body: unknown): WorldSnapshot {
  need(isObject(body), 'snapshot is not an object');
  need(typeof body.seq === 'number', 'snapshot.seq');
  need(typeof body.state_version === 'number', 'snapshot.state_version');
  need(
    isObject(body.clock) &&
      typeof body.clock.game_time_seconds === 'number' &&
      typeof body.clock.time_scale === 'number',
    'snapshot.clock',
  );
  need(isObject(body.map) && Array.isArray(body.map.locations), 'snapshot.map');
  need(isObject(body.character) && isObject(body.character.position), 'snapshot.character');
  need(isObject(body.army) && Array.isArray(body.army.units), 'snapshot.army');
  need(
    body.pending_tamed === undefined ||
      (isObject(body.pending_tamed) && Array.isArray(body.pending_tamed.units)),
    'snapshot.pending_tamed',
  );
  need(
    body.movement == null || (isObject(body.movement) && isObject(body.movement.path)),
    'snapshot.movement.path',
  );
  need(typeof body.tactic === 'string', 'snapshot.tactic');
  need(body.formation === undefined || isFormation(body.formation), 'snapshot.formation');
  need(Array.isArray(body.available_actions), 'snapshot.available_actions');
  need(
    body.ai === undefined ||
      (isObject(body.ai) &&
        typeof body.ai.mode === 'string' &&
        typeof body.ai.degraded === 'boolean'),
    'snapshot.ai',
  );
  need(
    body.world === undefined ||
      (isObject(body.world) &&
        Array.isArray(body.world.factions) &&
        Array.isArray(body.world.territories) &&
        Array.isArray(body.world.events)),
    'snapshot.world',
  );
  need(
    body.nearby === undefined || (isObject(body.nearby) && Array.isArray(body.nearby.entries)),
    'snapshot.nearby',
  );
  need(
    body.rest == null ||
      (isObject(body.rest) &&
        typeof body.rest.started_at_seconds === 'number' &&
        typeof body.rest.full_at_seconds === 'number'),
    'snapshot.rest',
  );
  need(
    body.paused_move == null ||
      (isObject(body.paused_move) &&
        typeof body.paused_move.reason === 'string' &&
        isObject(body.paused_move.target)),
    'snapshot.paused_move',
  );
  // PHASE 2 (all optional): a malformed block is a decode error rather than a half-drawn screen.
  need(
    body.catalog === undefined ||
      (isObject(body.catalog) &&
        Array.isArray(body.catalog.items) &&
        Array.isArray(body.catalog.skills)),
    'snapshot.catalog',
  );
  need(
    body.pending_loot === undefined || Array.isArray(body.pending_loot),
    'snapshot.pending_loot',
  );
  need(
    body.dungeon_entrances === undefined || Array.isArray(body.dungeon_entrances),
    'snapshot.dungeon_entrances',
  );
  need(
    body.dungeon == null || (isObject(body.dungeon) && isObject(body.dungeon.current_room)),
    'snapshot.dungeon',
  );
  need(
    body.shop == null || (isObject(body.shop) && Array.isArray(body.shop.stock)),
    'snapshot.shop',
  );
  need(
    body.tavern == null || (isObject(body.tavern) && Array.isArray(body.tavern.candidates)),
    'snapshot.tavern',
  );
  need(
    body.places === undefined ||
      (isObject(body.places) &&
        Array.isArray(body.places.discovered_places) &&
        Array.isArray(body.places.trails)),
    'snapshot.places',
  );
  need(
    !isObject(body.character) ||
      ((body.character.equipment === undefined || isObject(body.character.equipment)) &&
        (body.character.weapon_proficiency === undefined ||
          Array.isArray(body.character.weapon_proficiency)) &&
        (body.character.skill_progress === undefined ||
          Array.isArray(body.character.skill_progress)) &&
        (body.character.class_options === undefined ||
          Array.isArray(body.character.class_options))),
    'snapshot.character PHASE 2 fields',
  );
  need(
    body.special_actions === undefined || Array.isArray(body.special_actions),
    'snapshot.special_actions',
  );
  need(body.exploration === undefined || isObject(body.exploration), 'snapshot.exploration');
  need(body.npcs_here === undefined || Array.isArray(body.npcs_here), 'snapshot.npcs_here');
  need(
    body.class_offers === undefined || Array.isArray(body.class_offers),
    'snapshot.class_offers',
  );
  need(
    body.locked_class_offers === undefined || Array.isArray(body.locked_class_offers),
    'snapshot.locked_class_offers',
  );
  const character = decodeCharacterStats(body.character as Record<string, unknown>);
  const nearby = body.nearby === undefined ? undefined : decodeNearby(body.nearby);
  need(body.nearby === undefined || nearby !== null, 'snapshot.nearby');
  return {
    ...body,
    character,
    pending_tamed: body.pending_tamed ?? { units: [] },
    ...(nearby ? { nearby } : {}),
    // Entries missing a required field are dropped one by one; an absent field stays absent.
    ...(Array.isArray(body.npcs_here) ? { npcs_here: body.npcs_here.filter(isNpcHere) } : {}),
    ...(Array.isArray(body.class_offers)
      ? { class_offers: body.class_offers.filter(isClassOffer) }
      : {}),
    ...(Array.isArray(body.locked_class_offers)
      ? { locked_class_offers: body.locked_class_offers.filter(isLockedClassOffer) }
      : {}),
  } as unknown as WorldSnapshot;
}

const isNpcHere = (n: unknown): n is NpcHere =>
  isObject(n) &&
  typeof n.npc_id === 'string' &&
  typeof n.name === 'string' &&
  typeof n.role === 'string' &&
  typeof n.can_talk === 'boolean';

const isClassOffer = (o: unknown): o is ClassOffer =>
  isObject(o) &&
  typeof o.offer_id === 'string' &&
  typeof o.class_id === 'string' &&
  typeof o.source === 'string';

const isLockedClassOffer = (o: unknown): o is LockedClassOffer =>
  isObject(o) &&
  typeof o.offer_id === 'string' &&
  (o.kind === 'basic' || o.kind === 'advanced') &&
  typeof o.name === 'string';

const isInt = (v: unknown): v is number => typeof v === 'number' && Number.isInteger(v);
const isCell = (c: unknown): boolean => isObject(c) && isInt(c.col) && isInt(c.row);

/** `formation` (design/28): a grid with its placeable cells, and the saved placements. */
const isFormation = (f: unknown): boolean =>
  isObject(f) &&
  isObject(f.grid) &&
  isInt(f.grid.cols) &&
  isInt(f.grid.rows) &&
  typeof f.grid.cell === 'number' &&
  Array.isArray(f.grid.allowed) &&
  f.grid.allowed.every(isCell) &&
  Array.isArray(f.cells) &&
  f.cells.every((c) => isCell(c) && isInt((c as { unit_id?: unknown }).unit_id));

const isNearbyEntry = (e: unknown): e is NearbyEntry =>
  isObject(e) &&
  typeof e.id === 'string' &&
  typeof e.kind === 'string' &&
  typeof e.tier === 'string' &&
  typeof e.label === 'string' &&
  typeof e.attitude === 'string' &&
  typeof e.bearing === 'string' &&
  typeof e.distance_km === 'number';

/**
 * nearby (snapshot field and nearby_updated payload). Entries missing a required field are
 * dropped one by one; enum-like values are kept as sent. Null when the list itself is unusable.
 */
export function decodeNearby(body: unknown): Nearby | null {
  if (!isObject(body) || !Array.isArray(body.entries)) return null;
  if (typeof body.radius_km !== 'number' || typeof body.as_of_seconds !== 'number') return null;
  return {
    radius_km: body.radius_km,
    as_of_seconds: body.as_of_seconds,
    entries: body.entries.filter(isNearbyEntry),
  };
}

export function decodeAccepted(body: unknown): ActionAccepted {
  need(isObject(body) && body.status === 'accepted', 'action response status');
  need(typeof body.state_version === 'number', 'action.state_version');
  need(typeof body.real_duration_seconds === 'number', 'action.real_duration_seconds');
  return body as unknown as ActionAccepted;
}

export function decodeAllocationPreview(body: unknown): AllocationPreview {
  need(isObject(body), 'allocation preview');
  need(isNum(body.unspent_points), 'allocation preview.unspent_points');
  need(isNum(body.state_version), 'allocation preview.state_version');
  need(Array.isArray(body.stats), 'allocation preview.stats');
  const stats = body.stats.flatMap((s: unknown) =>
    isObject(s) && typeof s.stat === 'string' && Array.isArray(s.attributes)
      ? [
          {
            stat: s.stat,
            attributes: s.attributes.flatMap((a: unknown) =>
              isObject(a) && typeof a.id === 'string' && isNum(a.before) && isNum(a.after)
                ? [{ id: a.id, before: a.before, after: a.after }]
                : [],
            ),
          },
        ]
      : [],
  );
  return { unspent_points: body.unspent_points, state_version: body.state_version, stats };
}

export function decodePathPreview(body: unknown): PathPreview {
  need(isObject(body) && body.status === 'ok', 'path preview status');
  need(typeof body.state_version === 'number', 'path preview.state_version');
  const path = body.path;
  need(
    isObject(path) && Array.isArray(path.points) && Array.isArray(path.segments),
    'path preview.path',
  );
  need(
    path.points.length >= 2 && path.segments.length === path.points.length - 1,
    'path preview.path legs',
  );
  need(typeof path.total_seconds === 'number', 'path preview.path.total_seconds');
  return { path: path as unknown as PathView, state_version: body.state_version };
}

export function decodeBattleAccepted(body: unknown): BattleInputAccepted {
  need(isObject(body) && body.status === 'accepted', 'battle input response status');
  need(typeof body.battle_id === 'number', 'battle input.battle_id');
  need(typeof body.applied_tick === 'number', 'battle input.applied_tick');
  return { battle_id: body.battle_id, applied_tick: body.applied_tick };
}

/** Returns null when the body is not the `{status: 'rejected', ...}` error shape. */
export function decodeRejected(body: unknown): ApiErrorBody | null {
  if (!isObject(body) || body.status !== 'rejected') return null;
  if (typeof body.code !== 'string' || !(body.code in ERROR_STATUS)) return null;
  if (typeof body.message !== 'string' || typeof body.state_version !== 'number') return null;
  return body as unknown as ApiErrorBody;
}

export function decodeEventsPage(body: unknown): EventsPage {
  need(isObject(body) && Array.isArray(body.events), 'events page.events');
  need(typeof body.state_version === 'number', 'events page.state_version');
  need(
    body.next_before_seq === null || typeof body.next_before_seq === 'number',
    'events page.next_before_seq',
  );
  const events = body.events.map((raw) => {
    const event = decodeEvent(raw);
    need(event !== null, 'events page item');
    return event;
  });
  return {
    events,
    next_before_seq: body.next_before_seq,
    state_version: body.state_version,
  };
}
