import type { ActionId } from './actions';
import type { Tactic } from './army';
import { routeTravel } from './routeTravel';
import type { WorldSnapshot } from './snapshot';

const ACTION_LABELS: Record<ActionId, string> = {
  move_to_location: '이동',
  move_to_point: '지점 이동',
  cancel_move: '이동 취소',
  enlist_unit: '편입',
  release_unit: '방생',
  replace_unit: '교체',
  set_tactic: '전술 설정',
  set_formation: '진형 설정',
  rest: '휴식',
  contribute_event: '사건 기여',
  approach_nearby: '접근하기',
  set_move_mode: '이동 수단',
  resume_move: '계속 이동',
  equip_item: '장착',
  unequip_item: '해제',
  use_item: '사용',
  discard_item: '버리기',
  claim_loot: '전리품 수령',
  choose_starting_weapon: '시작 무기 선택',
  choose_class: '직업 선택',
  advance_class: '전직',
  investigate_sign: '흔적 조사',
  enter_dungeon: '던전 입장',
  choose_room: '방 선택',
  resolve_trap: '함정 대처',
  use_rest_room: '휴식방 사용',
  leave_dungeon: '던전 포기',
  buy_item: '구매',
  sell_item: '판매',
  sell_bulk: '일괄 판매',
  recruit_mercenary: '용병 고용',
  dismiss_unit: '해고',
  feed_unit: '급식',
};

export const TACTIC_LABELS: Record<Tactic, string> = {
  attack: '공격 우선',
  balanced: '균형',
  retreat: '후퇴 우선',
};

export function actionLabel(id: ActionId): string {
  return ACTION_LABELS[id];
}

/** Actions on waiting captures; they live in the army panel, not in the rail. */
export const PENDING_ACTIONS: readonly ActionId[] = ['enlist_unit', 'replace_unit'];

/** Tactic is set in the army panel (부대 tab), not in the rail. */
const ARMY_ACTIONS: readonly ActionId[] = ['set_tactic', 'set_formation'];

/** Chosen on the map panel (select → preview → confirm), so the rail does not list it. */
/** Cancel lives in the status bar's move line only (D-058 A). */
const STATUS_BAR_ACTIONS: readonly ActionId[] = ['cancel_move'];

const MAP_ACTIONS: readonly ActionId[] = ['move_to_point'];

/** Need a target picked on their own panel (world news, nearby), so the rail does not list them. */
const WORLD_ACTIONS: readonly ActionId[] = ['contribute_event', 'approach_nearby'];

/** PHASE 2 actions that need a target or a choice; they live on their own screens (bag, skills, class sheet …). */
const PHASE2_ACTIONS: readonly ActionId[] = [
  'equip_item',
  'unequip_item',
  'use_item',
  'discard_item',
  'claim_loot',
  'choose_starting_weapon',
  'choose_class',
  'advance_class',
  'investigate_sign',
  'enter_dungeon',
  'choose_room',
  'resolve_trap',
  'use_rest_room',
  'leave_dungeon',
  'buy_item',
  'sell_item',
  'sell_bulk',
  'recruit_mercenary',
  'dismiss_unit',
  'feed_unit',
];

/**
 * Rail buttons: what the server offers minus the pending-capture and tactic actions (army panel). Release
 * stays only when the army has someone to release; pending releases are in the army panel.
 */
export function railActions({
  available_actions,
  army,
}: Pick<WorldSnapshot, 'available_actions' | 'army'>): ActionId[] {
  return available_actions.filter(
    (id) =>
      !PENDING_ACTIONS.includes(id) &&
      !MAP_ACTIONS.includes(id) &&
      !STATUS_BAR_ACTIONS.includes(id) &&
      !WORLD_ACTIONS.includes(id) &&
      !ARMY_ACTIONS.includes(id) &&
      !PHASE2_ACTIONS.includes(id) &&
      (id !== 'release_unit' || army.units.length > 0),
  );
}

/**
 * Entry points for actions that are not rail buttons because they live on another tab: the rail
 * links to that tab so it is never empty while the server offers something (standing on a bare
 * point offers only `move_to_point` and `set_tactic`).
 */
export interface RailShortcut {
  id: ActionId;
  label: string;
  tab: 'map' | 'army';
}

const SHORTCUTS: readonly RailShortcut[] = [
  { id: 'move_to_point', label: '지도에서 이동', tab: 'map' },
  { id: 'set_tactic', label: '전술 설정', tab: 'army' },
];

export function railShortcuts({
  available_actions,
}: Pick<WorldSnapshot, 'available_actions'>): RailShortcut[] {
  return SHORTCUTS.filter((s) => available_actions.includes(s.id));
}

/** Actions that need a target first: the player picks one before anything is sent. */
export function needsTarget(id: ActionId): boolean {
  return id === 'move_to_location' || id === 'release_unit';
}

export interface MoveOption {
  id: string;
  name: string;
  minutes: number;
}

/**
 * Destinations the server offers a `move_to_location` for: the open routes from a node, or, when
 * stopped on a route, both of its ends (`to` first, then `from`, as the server lists them) with
 * the remaining time. A bare point offers none. Display only; the server still validates.
 */
export function moveOptions({
  map,
  character,
}: Pick<WorldSnapshot, 'map' | 'character'>): MoveOption[] {
  const pos = character.position;
  const nameOf = (id: string) => map.locations.find((l) => l.id === id)?.name ?? id;
  if (pos.type === 'stopped_on_route') {
    const route = map.routes.find((r) => r.id === pos.route);
    const travel = route && !route.blocked ? routeTravel(map, route) : null;
    if (!travel) return [];
    const traveled = Math.min(pos.traveled_seconds, travel.seconds);
    return [
      { id: pos.to, seconds: travel.seconds - traveled },
      { id: pos.from, seconds: traveled },
    ].map(({ id, seconds }) => ({ id, name: nameOf(id), minutes: Math.ceil(seconds / 60) }));
  }
  if (pos.type !== 'at_node') return [];
  const options: MoveOption[] = [];
  for (const r of map.routes) {
    if (r.blocked || (r.a !== pos.location && r.b !== pos.location)) continue;
    const id = r.a === pos.location ? r.b : r.a;
    const travel = routeTravel(map, r);
    if (travel) options.push({ id, name: nameOf(id), minutes: Math.round(travel.seconds / 60) });
  }
  return options;
}
