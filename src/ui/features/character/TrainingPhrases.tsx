import { passiveLabel } from '@/domain/trainingView';
import type { PassiveEntry } from '@/domain/stats';

/**
 * 단련 (걷기, 맷집 …): each activity as the server's coarse `phrase` only (owner, 2026-12-18):
 * no bar, no counter, no next step, no level number. Weapon masteries have their own cards.
 */
export function TrainingPhrases({ passives }: { passives: readonly PassiveEntry[] | undefined }) {
  const rows = (passives ?? []).filter((p) => !p.id.startsWith('weapon_'));
  if (rows.length === 0) return null;
  return (
    <section aria-label="단련" className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold text-neutral-400">단련</h3>
      <ul aria-label="단련 목록" className="flex flex-col gap-2">
        {rows.map((p) => (
          <li
            key={p.id}
            aria-label={passiveLabel(p)}
            className="flex flex-col gap-1 rounded border border-neutral-600 bg-neutral-800 p-2"
          >
            <h4 className="font-semibold">{passiveLabel(p)}</h4>
            <p className="text-sm break-words text-amber-200">{p.phrase}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
