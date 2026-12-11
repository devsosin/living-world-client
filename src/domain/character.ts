import type { Stats } from './stats';
import type { EntityId, GameSeconds, LocationId, RouteId } from './types';

/**
 * On a node, travelling `from` → `to` on a route since `departed_at`, or stopped on a route after
 * a cancel (`traveled_seconds` game seconds from `from` toward `to`; the clock no longer matters).
 */
export type Position =
  | { type: 'at_node'; location: LocationId }
  | {
      type: 'on_route';
      route: RouteId;
      from: LocationId;
      to: LocationId;
      departed_at: GameSeconds;
    }
  | {
      type: 'stopped_on_route';
      route: RouteId;
      from: LocationId;
      to: LocationId;
      traveled_seconds: GameSeconds;
    };

export interface ItemStack {
  item: string;
  count: number;
}

export interface Inventory {
  stacks: ItemStack[];
}

export interface Character {
  id: EntityId;
  name: string;
  job: 'adventurer';
  level: number;
  exp: number;
  hp: number;
  mp: number;
  stats: Stats;
  gold: number;
  food: number;
  taming: number;
  position: Position;
  skills: string[];
  inventory: Inventory;
}
