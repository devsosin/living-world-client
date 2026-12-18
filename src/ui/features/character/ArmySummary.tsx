import { shownUnitHp, type Rest } from '@/domain/rest';
import type { GameSeconds } from '@/domain/types';
import { UnitRarityBadge } from './UnitRarityBadge';
import { StatMeter } from './StatMeter';
import { UnitGrowth } from './UnitGrowth';
import { UnitActions } from './UnitActions';
import { UnitJobCard } from './UnitJobCard';
import { UnitStatSheet } from './UnitStatSheet';
import { UnitMorale } from './UnitMorale';
import { VariantInfo } from '@/ui/common/VariantInfo';
import type { UnitTraitDef } from '@/domain/variant';
import { UpkeepPreview } from './UpkeepPreview';
import type { ActionId } from '@/domain/actions';
import type { UnitSkillDef } from '@/domain/skills';
import { leadershipPhrase } from '@/domain/leadership';
import { summarizeArmy, type Army, type Unit } from '@/domain/army';

function unitKindLabel(unit: Unit): string {
  switch (unit.kind.type) {
    case 'mercenary':
      return '용병';
    case 'soldier':
      return '사병';
    case 'captured_monster':
      return '포획 몬스터';
  }
}

/** Counts, `n/8` command slots and the unit list. Solo play (no units) gets an empty state. */
export function ArmySummary({
  army,
  unitSkills,
  unitTraits,
  rest,
  snapshotSeconds = 0,
  now = 0,
  offered = [],
  inBattle = false,
}: {
  army: Army;
  /** Present while the character rests; unit HP then follows a line to `full_at_seconds`. */
  rest?: Rest | null;
  snapshotSeconds?: GameSeconds;
  now?: GameSeconds;
  /** `snapshot.available_actions`: which unit buttons (방생·급식) show. */
  offered?: readonly ActionId[];
  /** `snapshot.encounter` is set: unit stat points cannot be spent. */
  inBattle?: boolean;
  /** `catalog.unit_skills`: names of the unlocked signature skills. */
  unitSkills?: UnitSkillDef[];
  /** `catalog.unit_traits`: fallback text when a trait carries none. */
  unitTraits?: UnitTraitDef[];
}) {
  const sum = summarizeArmy(army);
  const leadership = leadershipPhrase(army.leadership_tier);
  return (
    <section aria-label="부대" className="flex flex-col gap-1 text-sm">
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">부대</h3>
        <span aria-label="지휘 슬롯">
          지휘 슬롯 {sum.used}/{sum.limit}
        </span>
      </div>
      <p className="text-neutral-400">
        용병 {sum.mercenaries} · 사병 {sum.soldiers} · 몬스터 {sum.monsters}
      </p>
      {leadership && (
        <p aria-label="통솔" className="break-words text-neutral-300">
          <span className="text-neutral-400">통솔 </span>
          {leadership}
        </p>
      )}
      <UpkeepPreview army={army} />
      {army.units.length === 0 ? (
        <p className="text-neutral-500">부대원이 없습니다. 혼자서 성장하고 스킬을 익히세요.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {army.units.map((u) => (
            <li key={u.id} className="flex flex-col gap-1 rounded bg-neutral-800 px-2 py-1">
              <div className="flex items-center justify-between">
                <span>
                  {u.name} <span className="text-neutral-400">({unitKindLabel(u)})</span>
                  <UnitRarityBadge unit={u} />
                </span>
                <span>
                  {rest && <span className="mr-1 text-emerald-300">휴식 중</span>}
                  {u.status === 'injured' && <span className="text-red-400">부상</span>}
                  {!u.battle_ready && (
                    <span
                      title="다음 전투에 나가지 못해요"
                      className="ml-1 rounded border border-neutral-500 px-1 text-xs text-neutral-300"
                    >
                      준비 안 됨<span className="sr-only"> · 다음 전투에 나가지 못해요</span>
                    </span>
                  )}
                </span>
              </div>
              <StatMeter
                label="HP"
                meterLabel={`${u.name} HP`}
                value={shownUnitHp(u, rest, snapshotSeconds, now)}
                max={u.stats.max_hp}
                barClass="bg-red-500"
              />
              <VariantInfo
                unitName={u.name}
                variant={u.variant}
                traitDefs={unitTraits}
                deviations
              />
              <UnitMorale unit={u} />
              <UnitJobCard unit={u} offered={offered} inBattle={inBattle} />
              <UnitGrowth unit={u} unitSkills={unitSkills} />
              <UnitStatSheet unit={u} offered={offered} inBattle={inBattle} />
              <UnitActions unit={u} offered={offered} />
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
