import { WEAPON_TYPES } from '@/domain/items';
import { weaponTypeLabel } from '@/domain/labels';
import type { WeaponProficiency as Proficiency } from '@/domain/skills';
import { SkillIcon } from '@/ui/common/SkillIcon';

/** The server's cap (D-038: 5 levels per weapon family). */
const MAX_LEVEL = 5;

/**
 * Weapon proficiency as passive skills in the skills list (D-038). Unlike discovered skills the
 * level and progress are exact (public); only families the player has used are listed.
 */
export function WeaponProficiency({ list }: { list: readonly Proficiency[] | undefined }) {
  const rows = WEAPON_TYPES.flatMap((t) => list?.filter((p) => p.weapon_type === t) ?? []);
  return (
    <>
      {rows.map((p) => {
        const pct = Math.round(Math.min(1, Math.max(0, p.progress)) * 100);
        const name = `${weaponTypeLabel(p.weapon_type)} 숙련`;
        return (
          <li
            key={p.weapon_type}
            aria-label={name}
            className="flex flex-col gap-1 rounded border border-neutral-600 bg-neutral-800 p-2"
          >
            <div className="flex items-baseline justify-between gap-2">
              <h3 className="flex items-center gap-1 font-semibold">
                <SkillIcon kind="passive" />
                {name}
              </h3>
              <span className="text-xs text-neutral-400">
                패시브 · {p.level}/{MAX_LEVEL}단계
              </span>
            </div>
            <p className="text-sm text-neutral-300">
              {weaponTypeLabel(p.weapon_type)} 계열을 쓸수록 단계마다 +3% 보정이 붙는다.
            </p>
            <div className="flex items-center gap-2 text-sm">
              <div
                role="meter"
                aria-label={`${weaponTypeLabel(p.weapon_type)} 숙련 진행`}
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={pct}
                aria-valuetext={`${pct}%`}
                className="h-2 flex-1 overflow-hidden rounded bg-neutral-700"
              >
                <div className="h-full bg-amber-400" style={{ width: `${pct}%` }} />
              </div>
              <span className="w-10 shrink-0 text-right tabular-nums">{pct}%</span>
            </div>
          </li>
        );
      })}
    </>
  );
}
