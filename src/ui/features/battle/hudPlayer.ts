import {
  playerUnitOf,
  type BattleFrame,
  type BattleStartInfo,
  type Cooldown,
  type Vec2,
} from '@/domain/battle';
import type { EntityId } from '@/domain/types';

/** What the HUD shows of the player, from the newest frame. */
export interface HudPlayer {
  pos: Vec2;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  cooldowns: Cooldown[];
}

export function hudPlayerOf(
  start: BattleStartInfo,
  frame: BattleFrame | null,
  me?: EntityId | null,
): HudPlayer | null {
  const info = playerUnitOf(start, me);
  const unit = info && frame?.units.find((u) => u.id === info.id);
  return info && unit
    ? {
        pos: unit.pos,
        hp: unit.hp,
        maxHp: info.max_hp,
        mp: unit.mp,
        maxMp: info.max_mp,
        cooldowns: unit.cd,
      }
    : null;
}
