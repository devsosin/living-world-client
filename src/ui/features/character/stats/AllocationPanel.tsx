import { baseStatLabel, statLabel } from '@/domain/labels';
import type { WeaponType } from '@/domain/items';
import { previewAllocation } from '@/domain/statPreview';
import { attributeText, partValueText } from '@/domain/statView';
import type { AttributeEntry, StatEntry } from '@/domain/stats';

interface Props {
  stat: string;
  stats: readonly StatEntry[];
  attributes: readonly AttributeEntry[];
  weapon: WeaponType | null;
  pending: boolean;
  /** Sends `allocate_stat` for one point; the sheet keeps the answer so a rejection outlives this panel. */
  onConfirm(): void;
  onClose(): void;
}

/**
 * Confirm step of an allocation: one point at a time (owner decision, no bulk). There is no
 * respec (D-126), so nothing is sent before the second press, and "이 배분의 효과" is the
 * estimate the design requires. The estimate is not authority: after confirming, the snapshot decides.
 */
export function AllocationPanel({
  stat,
  stats,
  attributes,
  weapon,
  pending,
  onConfirm,
  onClose,
}: Props) {
  const name = baseStatLabel(stat);
  const effects = previewAllocation(stats, attributes, stat, 1, weapon);

  return (
    <div
      role="group"
      aria-label={`${name} 배분`}
      className="flex flex-col gap-2 rounded border border-amber-300/60 bg-neutral-900 p-2"
    >
      <p className="font-semibold">
        {name} <span className="text-amber-300">+1</span>
      </p>
      <div aria-label="이 배분의 효과">
        <p className="text-xs text-neutral-400">이 배분의 효과 (예상)</p>
        {effects.length === 0 ? (
          <p className="text-sm text-neutral-400">능력치가 바로 달라지지는 않습니다.</p>
        ) : (
          <ul className="text-sm">
            {effects.map((e) => (
              <li key={e.id} className="tabular-nums">
                {statLabel(e.id)} {attributeText(e.id, e.before)} → {attributeText(e.id, e.after)}{' '}
                <span className="text-emerald-300">({partValueText(e.id, e.delta)})</span>
              </li>
            ))}
          </ul>
        )}
      </div>
      <p className="text-sm text-amber-200">한 번 올린 스탯은 되돌릴 수 없습니다.</p>
      <div className="flex gap-2">
        <button
          type="button"
          disabled={pending}
          onClick={onConfirm}
          className="min-h-11 flex-1 rounded border border-amber-300 px-3 font-semibold disabled:opacity-50"
        >
          {name} +1 확정
        </button>
        <button type="button" onClick={onClose} className="min-h-11 px-3">
          취소
        </button>
      </div>
    </div>
  );
}
