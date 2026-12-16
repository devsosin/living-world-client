import type { ReplayPlayer } from './replay';

/** Alive units per side at the player's current frame (a unit that fell or left is not counted). */
export function sideCounts(player: ReplayPlayer): { allied: number; hostile: number } {
  const cur = player.timeline.cur;
  const out = { allied: 0, hostile: 0 };
  if (!cur) return out;
  const units = player.replay.start.units;
  for (let i = 0; i < units.length; i++) {
    if (!cur.present[i] || cur.hp[i]! <= 0) continue;
    const s = cur.state[i]!;
    // 4 = defeated, 6 = withdrawn (UNIT_STATES order).
    if (s === 4 || s === 6) continue;
    if (units[i]!.side === 'allied') out.allied++;
    else out.hostile++;
  }
  return out;
}

/** `m:ss` of a tick position at the record's tick period. */
export function clockText(tick: number, tickMs: number): string {
  const sec = Math.floor((tick * tickMs) / 1000);
  return `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}`;
}
