import { formatCount } from '@/domain/numberFormat';
import { growthView } from '@/domain/unitGrowth';
import type { Unit } from '@/domain/army';
import type { UnitSkillDef } from '@/domain/skills';
import { StatMeter } from './StatMeter';

/** Level, XP and bond bars and the unlocked signature skills of a tamed monster. */
export function UnitGrowth({ unit, unitSkills }: { unit: Unit; unitSkills?: UnitSkillDef[] }) {
  const g = growthView(unit, unitSkills);
  if (!g) return null;
  const xpMax = g.capped ? Math.max(g.xp, 1) : g.xp + (g.xpToNext ?? 0);
  return (
    <div className="flex flex-col gap-1" aria-label={`${unit.name} 성장`}>
      <div className="flex flex-wrap items-baseline gap-x-2">
        <span className="font-semibold tabular-nums">Lv {formatCount(g.level)}</span>
        {g.capped && (
          <span
            className="rounded bg-amber-900/60 px-1.5 text-xs text-amber-200"
            title="주인의 레벨이 오르면 더 성장합니다"
          >
            상한{g.levelCap !== undefined ? ` Lv ${formatCount(g.levelCap)}` : ''}
          </span>
        )}
        {!g.capped && g.levelCap !== undefined && (
          <span className="text-xs text-neutral-400">상한 Lv {formatCount(g.levelCap)}</span>
        )}
        {!g.capped && g.xpToNext !== undefined && (
          <span className="text-xs text-neutral-400">다음 레벨까지 {formatCount(g.xpToNext)}</span>
        )}
      </div>
      <StatMeter
        label="XP"
        meterLabel={`${unit.name} 경험치`}
        value={g.capped ? xpMax : g.xp}
        max={xpMax}
        barClass={g.capped ? 'bg-amber-500' : 'bg-sky-500'}
        display={g.capped ? String(g.xp) : undefined}
      />
      {g.bond !== undefined && (
        <StatMeter
          label="유대"
          meterLabel={`${unit.name} 유대감`}
          value={g.bond}
          max={100}
          barClass="bg-pink-400"
        />
      )}
      {g.skills.length > 0 && (
        <ul aria-label={`${unit.name} 고유 스킬`} className="flex flex-wrap gap-1">
          {g.skills.map((s) => (
            <li
              key={s.id}
              title={s.description}
              className="rounded bg-violet-900/60 px-2 py-0.5 text-xs text-violet-100"
            >
              {s.name}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
