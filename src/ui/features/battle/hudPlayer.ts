import type { BattleFrame, BattleStartInfo, Cooldown, Vec2 } from '@/domain/battle';

/** What the HUD shows of the player, from the newest frame. */
export interface HudPlayer {
  pos: Vec2;
  hp: number;
  maxHp: number;
  mp: number;
  maxMp: number;
  cooldowns: Cooldown[];
}

export function hudPlayerOf(start: BattleStartInfo, frame: BattleFrame | null): HudPlayer | null {
  const info = start.units.find((u) => u.is_player);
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
