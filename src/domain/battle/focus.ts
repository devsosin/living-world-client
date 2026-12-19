import type { EntityId } from '../types';
import { variantView } from '../variant';
import type { PopKind } from './animation';
import { partnerUnits, playerUnitOf } from './joint';
import type { BattleStartInfo, Vec2 } from './types';

/** Fights with at most this many units show every skill bubble (up to the cap); bigger ones show only what matters. */
export const SMALL_FIGHT_UNITS = 30;
/** Most skill-name bubbles on screen at once. */
export const MAX_SKILL_BUBBLES = 6;
/** Most floating numbers on screen at once in a crowd (a small fight keeps the normal cap). */
export const MAX_CROWD_POPS = 10;
/** An ally this close to the player (map units) counts as "near the player". */
export const NEAR_PLAYER = 14;

/** Keep the `max` best-ranked items (lower rank first, newer first within a rank), in their original order. */
export function pickTop<T>(
  items: readonly T[],
  rank: (item: T) => number | null,
  max: number,
): T[] {
  const ranked = items.flatMap((item, i) => {
    const r = rank(item);
    return r === null ? [] : [{ item, i, r }];
  });
  if (ranked.length <= max) return ranked.map((x) => x.item);
  return ranked
    .sort((a, b) => a.r - b.r || b.i - a.i)
    .slice(0, max)
    .sort((a, b) => a.i - b.i)
    .map((x) => x.item);
}

/**
 * Which units deserve a speech bubble or a number when a fight is too big to show everything:
 * the player, notable (boss-like) individuals, allies near the player. A pure view rule; it decides nothing in the game.
 */
export class BattleFocus {
  readonly crowd: boolean;
  readonly playerId: EntityId | undefined;
  private readonly side = new Map<EntityId, 'allied' | 'hostile'>();
  private readonly notable = new Set<EntityId>();
  /** Other members' player units: kept readable in a crowd like a notable individual. */
  private readonly partners: Set<EntityId>;

  constructor(start: BattleStartInfo, me?: EntityId | null) {
    this.crowd = start.units.length > SMALL_FIGHT_UNITS;
    this.playerId = playerUnitOf(start, me)?.id;
    this.partners = new Set(partnerUnits(start, me).map((u) => u.id));
    for (const u of start.units) {
      this.side.set(u.id, u.side);
      if (variantView(u.variant)?.notable) this.notable.add(u.id);
    }
  }

  /** 0 player, 1 notable, 2 ally near the player, 3 anyone else (small fights only); null = no bubble. */
  bubbleRank(unit: EntityId, pos: Vec2, playerPos: Vec2 | undefined): number | null {
    if (unit === this.playerId) return 0;
    if (this.notable.has(unit) || this.partners.has(unit)) return 1;
    if (
      this.side.get(unit) === 'allied' &&
      playerPos &&
      Math.hypot(pos[0] - playerPos[0], pos[1] - playerPos[1]) <= NEAR_PLAYER
    )
      return 2;
    return this.crowd ? null : 3;
  }

  /** Numbers over the player first, then crits and skill damage, heals, plain hits; misses only in a small fight. */
  popRank(target: EntityId, kind: PopKind): number | null {
    if (!this.crowd) return 0;
    if (target === this.playerId) return 0;
    if (this.partners.has(target)) return 1;
    switch (kind) {
      case 'crit':
      case 'skill':
        return 1;
      case 'heal':
        return 2;
      case 'hit':
        return 3;
      case 'miss':
        return null;
    }
  }
}
