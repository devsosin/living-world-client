import type { WeaponType } from './items';
import { ATTRIBUTE_CAPS, statPart } from './statFormulas';
import type { AttributeEntry, StatEntry } from './stats';

/** One line of "이 배분의 효과": an attribute before and after (estimate). */
export interface AllocationEffect {
  id: string;
  before: number;
  after: number;
  delta: number;
}

/**
 * Estimated attribute change of putting `amount` points into `stat`, from the design/33 formulas.
 * Only attributes the server listed and the formulas cover appear, and only when they change.
 * It is an estimate (percent bonuses and later rules are not modelled); the server's snapshot is
 * what counts once the allocation is confirmed.
 */
export function previewAllocation(
  stats: readonly StatEntry[],
  attributes: readonly AttributeEntry[],
  stat: string,
  amount: number,
  weapon?: WeaponType | null,
): AllocationEffect[] {
  if (amount <= 0) return [];
  const before: Record<string, number> = {};
  for (const s of stats) before[s.id] = s.total;
  const after = { ...before, [stat]: (before[stat] ?? 0) + amount };
  const out: AllocationEffect[] = [];
  for (const a of attributes) {
    const from = statPart(a.id, before, weapon);
    const to = statPart(a.id, after, weapon);
    if (from === null || to === null) continue;
    const cap = ATTRIBUTE_CAPS[a.id];
    // The cap applies to the whole value (stat part + mastery/gear parts), not to the stat part.
    const raw = a.value + (to - from);
    const next = cap === undefined ? raw : Math.min(cap, raw);
    const delta = Math.round((next - a.value) * 10) / 10;
    if (delta !== 0) out.push({ id: a.id, before: a.value, after: a.value + delta, delta });
  }
  return out;
}
