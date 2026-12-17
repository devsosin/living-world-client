import type { Unit } from '@/domain/army';
import { unitRarityLabel } from '@/domain/unitStatView';

const TONE: Record<string, string> = {
  common: 'border-neutral-500 text-neutral-300',
  rare: 'border-sky-400 text-sky-300',
  epic: 'border-violet-400 text-violet-300',
  legendary: 'border-amber-400 text-amber-300',
};

/** Rarity chip of a unit: the Korean name carries the meaning, colour only adds to it. */
export function UnitRarityBadge({ unit }: { unit: Pick<Unit, 'rarity'> }) {
  if (unit.rarity === undefined) return null;
  const tone = Object.hasOwn(TONE, unit.rarity) ? TONE[unit.rarity] : TONE.common;
  return (
    <span
      aria-label={`희귀도 ${unitRarityLabel(unit.rarity)}`}
      className={`ml-1 rounded border px-1 text-xs ${tone}`}
    >
      {unitRarityLabel(unit.rarity)}
    </span>
  );
}
