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
  allocate_stat: '스탯 배분',
  allocate_unit_stat: '부대원 스탯 배분',
  promote_unit: '승급',
  train_dummy: '허수아비 수련',
  start_training: '자동 수련 시작',
  stop_training: '자동 수련 멈춤',
  rest: '휴식',
  contribute_event: '사건 기여',
  join_skirmish: '접전 참가',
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
  talk_npc: '대화',
  dialogue_choose: '대답',
  dialogue_end: '대화 끝내기',
  party_create: '파티 만들기',
  party_invite: '파티 초대',
  party_accept: '초대 수락',
  party_decline: '초대 거절',
  party_leave: '파티 나가기',
  party_kick: '내보내기',
  party_transfer: '파티장 넘기기',
  party_disband: '파티 해산',
  party_propose_move: '파티 이동 제안',
  party_ready: '이동 준비',
  party_split: '따로 가기',
};

export const TACTIC_LABELS: Record<Tactic, string> = {
  attack: '공격 우선',
  balanced: '균형',
  retreat: '후퇴 우선',
};

export function actionLabel(id: ActionId): string {
  return ACTION_LABELS[id];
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
