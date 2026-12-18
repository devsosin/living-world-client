import { baseStatLabel, statLabel } from '@/domain/labels';
import { equippedWeaponType, mainStatOf } from '@/domain/statView';
import { skillCards, splitSkillCards, unusableReason, type SkillCard } from '@/domain/skillView';
import { SkillIcon } from '@/ui/common/SkillIcon';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { MasteryBar } from './MasteryBar';
import { TrainingPhrases } from './TrainingPhrases';
import { WeaponProficiency } from './WeaponProficiency';

const KIND_LABEL: Record<string, string> = {
  active: '액티브',
  passive: '패시브',
  exploration: '탐험',
  support: '지원',
};

function Card({ card }: { card: SkillCard }) {
  const { def } = card;
  const { data } = useSnapshot();
  const setSheetTab = useUiStore((s) => s.setSheetTab);
  const weapon = data ? equippedWeaponType(data.character, data.catalog) : null;
  // Which base stat feeds each unmet value, so the player knows what to raise (design/33).
  const hints = [...new Set(card.unmet.map((u) => baseStatLabel(mainStatOf(u.stat, weapon))))];
  const reqs = Object.entries(def.requirements ?? {});
  const blocked = unusableReason(def);
  return (
    <li
      aria-disabled={blocked ? true : undefined}
      className={`flex flex-col gap-1 rounded border p-2 ${blocked ? 'border-neutral-700 bg-neutral-900 opacity-60' : 'border-neutral-600 bg-neutral-800'}`}
    >
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="flex items-center gap-1 font-semibold">
          <SkillIcon kind={def.kind} icon={def.icon} />
          {def.name}
        </h3>
        <span className="text-xs text-neutral-400">
          {KIND_LABEL[def.kind] ?? '기술'} · 숙련 {card.mastery}
        </span>
      </div>
      {blocked && (
        <p className="text-sm font-semibold text-amber-200">지금은 쓸 수 없다 · {blocked}</p>
      )}
      {def.description && <p className="text-sm text-neutral-300">{def.description}</p>}
      <MasteryBar steps={card.steps} name={def.name} />
      {def.mastery_effects && def.mastery_effects.length > 0 && (
        <ul className="text-xs text-neutral-400">
          {def.mastery_effects.map((e) => (
            <li key={e}>· {e}</li>
          ))}
        </ul>
      )}
      {reqs.length > 0 && (
        <p className="text-xs">
          <span className="text-neutral-400">요건 </span>
          {reqs.map(([stat, needed]) => {
            const unmet = card.unmet.some((u) => u.stat === stat);
            return (
              <span
                key={stat}
                className={unmet ? 'font-semibold text-red-300' : 'text-neutral-300'}
              >
                {statLabel(stat)} {needed}
                {unmet && ' 필요'}
                {'  '}
              </span>
            );
          })}
        </p>
      )}
      {hints.length > 0 && data?.character.base_stats && (
        <button
          type="button"
          onClick={() => setSheetTab('stats')}
          className="min-h-11 self-start rounded border border-neutral-600 px-3 text-xs hover:bg-neutral-700"
        >
          {hints.join('·')} 스탯을 올리면 닿는다 · 능력 화면
        </button>
      )}
    </li>
  );
}

/**
 * A skill seen but not learned (D-068, e.g. used by an enemy): named for reference, never drawn as
 * usable — no mastery bar, no stat requirements, dimmed, with the rule stated. It is also in the codex.
 */
function SeenCard({ card }: { card: SkillCard }) {
  const { def } = card;
  return (
    <li className="flex flex-col gap-1 rounded border border-dashed border-neutral-700 bg-neutral-900 p-2 opacity-80">
      <h4 className="flex items-center gap-1 font-semibold text-neutral-300">
        <SkillIcon kind={def.kind} icon={def.icon} />
        {def.name}
      </h4>
      {def.description && <p className="text-sm text-neutral-400">{def.description}</p>}
      {def.hint && <p className="text-sm text-amber-200/80">단서: {def.hint}</p>}
      <p className="text-xs text-neutral-400">아직 익히지 못했다. 익혀야 쓸 수 있다.</p>
    </li>
  );
}

/**
 * Learned skills first (usable cards); discovered-only skills below, apart and not usable (owner,
 * 2026-12-15). Only skills the server revealed (D-035) are drawn: no "?" slots, no hints about what is
 * still hidden. The cards come from the snapshot catalog.
 */
export function SkillsPanel() {
  const { data } = useSnapshot();
  if (!data) return null;
  const { learned: cards, seen } = splitSkillCards(skillCards(data.character, data.catalog));
  const proficiency = data.character.weapon_proficiency;
  const empty = cards.length === 0 && seen.length === 0 && !proficiency?.length;
  return (
    <section aria-label="스킬" className="flex flex-col gap-2">
      {empty ? (
        <p className="text-sm text-neutral-400">
          아직 익힌 기술이 없다. 모험하다 보면 문득 깨닫게 될 것이다.
        </p>
      ) : (
        <ul aria-label="스킬 목록" className="flex flex-col gap-2">
          <WeaponProficiency list={proficiency} passives={data.character.passives} />
          {cards.map((c) => (
            <Card key={c.def.id} card={c} />
          ))}
        </ul>
      )}
      <TrainingPhrases passives={data.character.passives} />
      {seen.length > 0 && (
        <section aria-label="본 적 있는 기술" className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-neutral-400">본 적 있는 기술 (사용 불가)</h3>
          <ul aria-label="본 적 있는 기술 목록" className="flex flex-col gap-2">
            {seen.map((c) => (
              <SeenCard key={c.def.id} card={c} />
            ))}
          </ul>
        </section>
      )}
    </section>
  );
}
