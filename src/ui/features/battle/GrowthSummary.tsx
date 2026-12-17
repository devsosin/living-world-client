import type { UnitGrowthRow } from '@/domain/battle';
import type { Unit } from '@/domain/army';
import type { UnitSkillDef } from '@/domain/skills';
import { formatCount } from '@/domain/numberFormat';
import { skillName, statLabel } from '@/domain/labels';

interface Props {
  rows: UnitGrowthRow[];
  army: readonly Unit[];
  unitSkills?: readonly UnitSkillDef[];
}

const signed = (n: number) => (n > 0 ? `+${n}` : String(n));

/** Per-monster growth lines of the battle result: XP, level up (new stats), unlocked skill, bond. */
export function GrowthSummary({ rows, army, unitSkills = [] }: Props) {
  if (rows.length === 0) return null;
  return (
    <section aria-label="몬스터 성장">
      <h3 className="font-semibold">몬스터 성장</h3>
      <ul className="flex flex-col gap-1.5">
        {rows.map((r) => {
          const name = army.find((u) => u.id === r.unitId)?.name ?? '몬스터';
          const stats = r.levelUp
            ? (['max_hp', 'attack', 'defense'] as const)
                .map((k) => `${statLabel(k)} ${r.levelUp!.stats[k]}`)
                .join(' · ')
            : null;
          return (
            <li key={r.unitId} className="text-sm">
              <span className="font-semibold">{name}</span>
              <ul className="pl-3 text-neutral-200">
                {r.xp &&
                  (r.xp.capped ? (
                    <li className="text-amber-300">
                      상한이라 경험치를 얻지 못함 (주인의 레벨이 필요)
                    </li>
                  ) : (
                    <li>경험치 +{formatCount(r.xp.amount)}</li>
                  ))}
                {r.levelUp && (
                  <li className="text-amber-300">
                    레벨 업! Lv {formatCount(r.levelUp.from)} → Lv {formatCount(r.levelUp.to)}
                    <span className="block text-xs text-neutral-400">{stats}</span>
                  </li>
                )}
                {r.skills.map((id) => (
                  <li key={id} className="text-violet-300">
                    스킬 해금: {unitSkills.find((s) => s.id === id)?.name ?? skillName(id)}
                  </li>
                ))}
                {r.bond && (
                  <li className={r.bond.delta < 0 ? 'text-red-300' : undefined}>
                    유대감 {signed(r.bond.delta)} (현재 {r.bond.bond})
                  </li>
                )}
              </ul>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
