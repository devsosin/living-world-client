import { useEffect, useRef } from 'react';
import type { Unit } from '@/domain/army';
import { jobView } from '@/domain/jobView';
import { unitRarityLabel } from '@/domain/unitStatView';

const TONE: Record<string, string> = {
  common: 'text-neutral-200',
  rare: 'text-sky-300',
  epic: 'text-violet-300',
  legendary: 'text-amber-300',
};

/**
 * The moment after a hire: the unit's rarity and job, which the tavern never showed before. The
 * words carry the meaning (colour only adds); motion is CSS and switches off under reduced motion.
 * Everything comes from the confirmed snapshot's new army unit, nothing is rolled here.
 */
export function HireReveal({ unit, onClose }: { unit: Unit; onClose: () => void }) {
  const job = jobView(unit);
  const okRef = useRef<HTMLButtonElement>(null);
  useEffect(() => okRef.current?.focus(), []);
  const rarity = unit.rarity === undefined ? null : unitRarityLabel(unit.rarity);
  const tone = unit.rarity && Object.hasOwn(TONE, unit.rarity) ? TONE[unit.rarity] : TONE.common;
  return (
    <div
      role="status"
      aria-label={`${unit.name} 고용 결과`}
      className="hire-reveal flex flex-col items-center gap-1 rounded border border-amber-300/70 bg-neutral-800 p-3 text-center"
    >
      <p className="text-xs text-neutral-400">새 동료</p>
      <p className="text-base font-semibold">{unit.name}</p>
      {rarity && (
        <p className={`hire-reveal-word text-2xl font-bold ${tone}`}>
          <span className="sr-only">희귀도 </span>
          {rarity}
        </p>
      )}
      {job && (
        <p className="text-sm text-neutral-200">
          <span className="sr-only">직업 </span>
          {job.name} <span className="text-xs text-neutral-400">{job.tierText}</span>
        </p>
      )}
      <button
        ref={okRef}
        type="button"
        onClick={onClose}
        className="mt-1 min-h-11 rounded border border-neutral-500 px-4 text-sm hover:bg-neutral-700"
      >
        확인
      </button>
    </div>
  );
}
