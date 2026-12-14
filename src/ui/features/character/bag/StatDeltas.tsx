import { statLabel } from '@/domain/labels';
import type { StatDelta } from '@/domain/bagView';

/** "↑ 공격 +3" / "↓ 회피 -1": color plus arrow, so the sign never rides on color alone. */
export function StatDeltas({ deltas }: { deltas: StatDelta[] }) {
  if (deltas.length === 0) return <p className="text-sm text-neutral-400">능력치 변화 없음</p>;
  return (
    <ul aria-label="착용 시 변화" className="flex flex-wrap gap-x-3 gap-y-1 text-sm">
      {deltas.map(({ stat, delta }) => (
        <li key={stat} className={delta > 0 ? 'text-emerald-300' : 'text-red-300'}>
          {delta > 0 ? '↑' : '↓'} {statLabel(stat)} {delta > 0 ? `+${delta}` : delta}
        </li>
      ))}
    </ul>
  );
}
