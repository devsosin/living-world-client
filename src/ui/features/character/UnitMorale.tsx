import type { Unit } from '@/domain/army';
import { moraleView, unitReadiness, type MoraleTier } from '@/domain/upkeep';
import { StatMeter } from './StatMeter';

const BAR: Record<MoraleTier, string> = {
  steady: 'bg-emerald-500',
  shaken: 'bg-yellow-500',
  low: 'bg-orange-500',
  critical: 'bg-red-500',
};

/** Morale bar, its battle effect and the unit's state: ready, injured or sitting out (< 20). */
export function UnitMorale({ unit }: { unit: Unit }) {
  const m = moraleView(unit);
  if (!m) return null;
  const readiness = unitReadiness(unit);
  return (
    <div className="flex flex-col gap-0.5">
      <StatMeter
        label="사기"
        meterLabel={`${unit.name} 사기`}
        value={m.value}
        max={100}
        barClass={BAR[m.tier]}
      />
      <p className="flex flex-wrap items-center gap-x-2 text-xs text-neutral-400">
        <span>
          {m.label} · {m.effect}
        </span>
        {readiness === 'sitting_out' && (
          <span className="rounded bg-red-900/70 px-1.5 text-red-200">불참 · 이탈 위험</span>
        )}
        {readiness === 'ready' && m.tier !== 'critical' && (
          <span className="text-emerald-300">출전 가능</span>
        )}
        {readiness === 'injured' && <span className="text-red-300">부상 · 불참</span>}
      </p>
    </div>
  );
}
