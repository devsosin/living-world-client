import { WEAPON_TYPES } from '@/domain/items';
import { weaponTypeLabel } from '@/domain/labels';
import type { WeaponProficiency as Proficiency } from '@/domain/skills';
import type { PassiveEntry } from '@/domain/stats';
import { SkillIcon } from '@/ui/common/SkillIcon';

/**
 * Weapon proficiency as passive skills in the skills list (D-038). Only families the player has
 * used are listed. The level is shown only as the server's coarse `phrase` of the matching
 * `weapon_<type>` passive: no bar, no step number, no percent (owner, 2026-12-18).
 */
export function WeaponProficiency({
  list,
  passives,
}: {
  list: readonly Proficiency[] | undefined;
  passives: readonly PassiveEntry[] | undefined;
}) {
  const rows = WEAPON_TYPES.flatMap((t) => list?.filter((p) => p.weapon_type === t) ?? []);
  return (
    <>
      {rows.map((p) => {
        const name = `${weaponTypeLabel(p.weapon_type)} 숙련`;
        const phrase = passives?.find((x) => x.id === `weapon_${p.weapon_type}`)?.phrase;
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
              <span className="text-xs text-neutral-400">패시브</span>
            </div>
            <p className="text-sm text-neutral-300">
              {weaponTypeLabel(p.weapon_type)} 계열을 쓸수록 손에 익는다.
            </p>
            {phrase && <p className="text-sm break-words text-amber-200">{phrase}</p>}
          </li>
        );
      })}
    </>
  );
}
