import { bearingLabel, type Nearby } from './nearby';
import type { ExplorationHint } from './specialActions';

/**
 * Short panel copy for the automatic-discovery hint. Only the result is shown: step 1 is a vague feeling,
 * step 2 names a direction. No gauge, count or distance appears anywhere (private to the player).
 */
export function hintCopy(hint: ExplorationHint): string {
  if (hint.step >= 2 && hint.bearing)
    return `${bearingLabel(hint.bearing)}쪽 어딘가에 흔적이 있는 듯하다`;
  return '이 근처에 누군가 다닌 흔적이 있는 듯하다';
}

/** Ids of `sign` entries the player has not yet seen in the panel (a freshly revealed trace). */
export function unseenSignIds(nearby: Nearby | undefined, seen: readonly string[]): string[] {
  return (nearby?.entries ?? [])
    .filter((e) => e.tier === 'sign' && !seen.includes(e.id))
    .map((e) => e.id);
}
