import { statLabel } from '@/domain/labels';
import { skillCards, type SkillCard } from '@/domain/skillView';
import { SkillIcon } from '@/ui/common/SkillIcon';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { MasteryBar } from './MasteryBar';
import { WeaponProficiency } from './WeaponProficiency';

const KIND_LABEL: Record<string, string> = {
  active: '액티브',
  passive: '패시브',
  exploration: '탐험',
  support: '지원',
};

function Card({ card }: { card: SkillCard }) {
  const { def } = card;
  const reqs = Object.entries(def.requirements ?? {});
  return (
    <li className="flex flex-col gap-1 rounded border border-neutral-600 bg-neutral-800 p-2">
      <div className="flex items-baseline justify-between gap-2">
        <h3 className="flex items-center gap-1 font-semibold">
          <SkillIcon kind={def.kind} icon={def.icon} />
          {def.name}
        </h3>
        <span className="text-xs text-neutral-400">
          {KIND_LABEL[def.kind] ?? '기술'} · 숙련 {card.mastery}
        </span>
      </div>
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
    </li>
  );
}

/**
 * Discovered skills only (D-035): no "?" slots, no hints about what is still hidden. The cards
 * come from the snapshot catalog, so a skill the server has not revealed cannot be drawn.
 */
export function SkillsPanel() {
  const { data } = useSnapshot();
  if (!data) return null;
  const cards = skillCards(data.character, data.catalog);
  const proficiency = data.character.weapon_proficiency;
  const empty = cards.length === 0 && !proficiency?.length;
  return (
    <section aria-label="스킬" className="flex flex-col gap-2">
      {empty ? (
        <p className="text-sm text-neutral-400">
          아직 익힌 기술이 없다. 모험하다 보면 문득 깨닫게 될 것이다.
        </p>
      ) : (
        <ul aria-label="스킬 목록" className="flex flex-col gap-2">
          <WeaponProficiency list={proficiency} />
          {cards.map((c) => (
            <Card key={c.def.id} card={c} />
          ))}
        </ul>
      )}
    </section>
  );
}
