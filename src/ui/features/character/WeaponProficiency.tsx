import { WEAPON_TYPES } from '@/domain/items';
import { weaponTypeLabel } from '@/domain/labels';
import type { WeaponProficiency as Proficiency } from '@/domain/skills';

/** Weapon proficiency is public (D-038): exact level and progress per family, only for families the player has used. */
export function WeaponProficiency({ list }: { list: readonly Proficiency[] | undefined }) {
  const rows = WEAPON_TYPES.flatMap((t) => list?.filter((p) => p.weapon_type === t) ?? []);
  if (rows.length === 0) return null;
  return (
    <section aria-label="무기 숙련" className="flex flex-col gap-1">
      <h3 className="text-sm font-semibold text-neutral-300">무기 숙련</h3>
      <ul className="flex flex-col gap-1">
        {rows.map((p) => {
          const pct = Math.round(Math.min(1, Math.max(0, p.progress)) * 100);
          return (
            <li key={p.weapon_type} className="flex items-center gap-2 text-sm">
              <span className="w-14 shrink-0">{weaponTypeLabel(p.weapon_type)}</span>
              <span className="w-10 shrink-0 text-neutral-400 tabular-nums">{p.level}단계</span>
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
            </li>
          );
        })}
      </ul>
    </section>
  );
}
