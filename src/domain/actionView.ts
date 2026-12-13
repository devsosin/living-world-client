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
  rest: '휴식',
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
const ARMY_ACTIONS: readonly ActionId[] = ['set_tactic'];

/** Chosen on the map panel (select → preview → confirm), so the rail does not list it. */
const MAP_ACTIONS: readonly ActionId[] = ['move_to_point'];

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
      !ARMY_ACTIONS.includes(id) &&
      (id !== 'release_unit' || army.units.length > 0),
  );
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
