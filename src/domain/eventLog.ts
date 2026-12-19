import type { EventStaging } from './ai';
import type { CatchUp, CatchUpHighlight, EventKind, StateChangeCause, WorldEvent } from './events';

/** Keep the log bounded; older entries scroll out of memory, not out of the server's record. */
export const MAX_LOG_ENTRIES = 200;
/** Ambient narration has its own cap so a long trip cannot push action/battle lines out of the log. */
export const MAX_NARRATION_ENTRIES = 40;

export const isNarration = (e: WorldEvent): boolean => e.kind === 'narration';

/** Merge confirmed events into the log: ordered by `seq`, duplicates (replays) dropped. */
export function mergeEvents(
  log: readonly WorldEvent[],
  incoming: readonly WorldEvent[],
): WorldEvent[] {
  const bySeq = new Map<number, WorldEvent>();
  const restagings: Array<Extract<WorldEvent, { kind: 'staging_updated' }>> = [];
  for (const e of [...log, ...incoming]) {
    if (e.kind === 'staging_updated') restagings.push(e);
    else bySeq.set(e.seq, e);
  }
  // `staging_updated` is not a log line: it swaps the late AI text into the event it names.
  // Unknown target (outside the window): dropped; a re-read of the page carries the text instead.
  for (const r of restagings) {
    const target = bySeq.get(r.payload.event_seq);
    if (target) bySeq.set(target.seq, restage(target, r.payload.staging));
  }
  const sorted = [...bySeq.values()].sort((a, b) => a.seq - b.seq);
  const keepNarration = new Set(
    sorted
      .filter(isNarration)
      .slice(-MAX_NARRATION_ENTRIES)
      .map((e) => e.seq),
  );
  return sorted.filter((e) => !isNarration(e) || keepNarration.has(e.seq)).slice(-MAX_LOG_ENTRIES);
}

function restage(e: WorldEvent, staging: EventStaging): WorldEvent {
  // A talk line's own text follows the staged sentence (server contract).
  if (e.kind === 'dialogue_line') {
    return {
      ...e,
      staging,
      payload: { ...e.payload, line: { text: staging.text, source: staging.source } },
    };
  }
  return { ...e, staging } as WorldEvent;
}

const KIND_LABELS: Record<EventKind, string> = {
  move_started: '이동',
  move_completed: '도착',
  move_cancelled: '취소',
  encounter_started: '조우',
  unit_enlisted: '편입',
  state_changed: '상태',
  battle_started: '전투 시작',
  battle_ended: '전투 종료',
  world_event_started: '사건',
  world_event_updated: '사건',
  world_event_resolved: '사건 종료',
  territory_changed: '영토',
  war_report: '전황',
  narration: '길',
  staging_updated: '연출',
  catch_up_completed: '요약',
  move_mode_changed: '이동 수단',
  chief_action: '세력',
  rest_started: '휴식',
  rest_ended: '휴식',
  move_paused: '멈춤',
  item_gained: '획득',
  key_item_removed: '열쇠 반납',
  loot_pending: '전리품 보류',
  loot_discarded: '전리품 소실',
  equipment_changed: '장비',
  item_used: '사용',
  skill_discovered: '스킬 발견',
  skill_seen: '기술 목격',
  skill_learned: '깨달음',
  skill_mastery_up: '숙련',
  weapon_proficiency_up: '무기 숙련',
  starting_weapon_chosen: '시작 무기',
  class_chosen: '직업',
  class_advanced: '전직',
  dialogue_line: '대화',
  dialogue_ended: '대화',
  class_offer_available: '전직',
  class_offer_withdrawn: '전직',
  npc_event_completed: '의뢰',
  trail_progressed: '단서',
  place_discovered: '발견',
  special_action_offered: '눈에 띔',
  exploration_hint: '낌새',
  dungeon_entered: '던전',
  dungeon_room_entered: '던전',
  dungeon_room_resolved: '던전',
  dungeon_cleared: '던전 정복',
  dungeon_failed: '던전 실패',
  dungeon_left: '던전',
  shop_traded: '거래',
  upkeep_settled: '정산',
  unit_morale_changed: '사기',
  unit_deserted: '이탈',
  leadership_tier_changed: '통솔',
  unit_recruited: '고용',
  unit_dismissed: '해고',
  unit_xp_gained: '경험치',
  unit_level_up: '레벨 업',
  unit_skill_unlocked: '스킬 해금',
  bond_changed: '유대감',
  stat_points_gained: '스탯 포인트',
  stat_allocated: '스탯',
  stat_trained: '성장',
  training_progress: '자동 수련',
  passive_level_up: '단련',
  training_hint: '성장',
  npc_bond_changed: '호감',
  training_window_closed: '안내',
  quest_accepted: '의뢰',
  quest_progressed: '의뢰',
  quest_completed: '의뢰',
  unit_stat_allocated: '부대 스탯',
  unit_promoted: '승급',
  party_updated: '파티',
  party_invite_received: '파티 초대',
  party_invite_ended: '파티 초대',
  party_move_proposed: '파티 이동',
  party_move_ready: '파티 이동',
  party_move_departed: '파티 출발',
  party_move_ended: '파티 이동',
};

/** Every event kind the server stores (the operator's log filter suggests these). */
export const EVENT_KINDS = Object.keys(KIND_LABELS) as EventKind[];

export function eventLabel(kind: EventKind): string {
  return KIND_LABELS[kind];
}

/** Events the player must notice get emphasis; the wording is always the server's `text`. */
export function isHighlighted(kind: EventKind): boolean {
  return (
    kind === 'encounter_started' ||
    kind === 'unit_enlisted' ||
    kind === 'battle_started' ||
    kind === 'battle_ended' ||
    kind === 'world_event_started' ||
    kind === 'world_event_resolved' ||
    kind === 'territory_changed' ||
    kind === 'move_paused' ||
    kind === 'skill_discovered' ||
    kind === 'skill_learned' ||
    kind === 'class_chosen' ||
    kind === 'class_advanced' ||
    kind === 'class_offer_available' ||
    kind === 'loot_pending' ||
    kind === 'special_action_offered' ||
    kind === 'dungeon_cleared' ||
    kind === 'dungeon_failed' ||
    kind === 'unit_deserted' ||
    kind === 'stat_points_gained'
  );
}

const CAUSE_LABELS: Partial<Record<StateChangeCause['type'], string>> = {
  tamed_pending: '보류',
  pending_auto_released: '자동 방생',
  unit_released: '방생',
};

/** Chip label of a log entry; `state_changed` is refined by its cause (pending flow). */
export function eventTag(event: WorldEvent): string {
  // The server continued a move after a won battle.
  if (event.kind === 'move_started' && event.payload.resumed) return '이동을 이어 간다';
  // The server sends the clue count of a trail it already showed the player (n of m).
  if (event.kind === 'trail_progressed')
    return `단서 ${event.payload.clues}/${event.payload.needed}`;
  if (event.kind === 'state_changed') {
    return CAUSE_LABELS[event.payload.cause.type] ?? eventLabel(event.kind);
  }
  return eventLabel(event.kind);
}

/** Like `isHighlighted`, plus the pending-flow causes the player has to act on or notice. */
export function isEventHighlighted(event: WorldEvent): boolean {
  if (event.kind === 'state_changed') {
    const { type } = event.payload.cause;
    return type === 'tamed_pending' || type === 'pending_auto_released';
  }
  // The player did not choose this one: running out of breath is worth noticing.
  if (event.kind === 'move_mode_changed') return event.payload.reason === 'stamina_depleted';
  return isHighlighted(event.kind);
}

/** "게임 시간 2시간 30분" part of the catch-up title; under a minute shows "1분 미만". */
export function formatAway(seconds: number): string {
  const minutes = Math.floor(Math.max(0, seconds) / 60);
  if (minutes < 1) return '1분 미만';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}분`;
  return m === 0 ? `${h}시간` : `${h}시간 ${m}분`;
}

export const MAX_CATCH_UP_LINES = 5;

/** Highlight lines to show: most important first (stable for ties), at most 5. */
export function catchUpLines(c: CatchUp): CatchUpHighlight[] {
  return [...c.highlights].sort((a, b) => b.importance - a.importance).slice(0, MAX_CATCH_UP_LINES);
}
