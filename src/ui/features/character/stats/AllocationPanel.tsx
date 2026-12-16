import { useState } from 'react';
import { baseStatLabel, statLabel } from '@/domain/labels';
import type { WeaponType } from '@/domain/items';
import { formatCount } from '@/domain/numberFormat';
import { previewAllocation } from '@/domain/statPreview';
import { allocationPresets, attributeText, clampAmount, partValueText } from '@/domain/statView';
import type { AttributeEntry, StatEntry } from '@/domain/stats';

interface Props {
  stat: string;
  stats: readonly StatEntry[];
  attributes: readonly AttributeEntry[];
  weapon: WeaponType | null;
  unspent: number;
  pending: boolean;
  /** Sends `allocate_stat`; the sheet keeps the answer so a rejection outlives this panel. */
  onConfirm(amount: number): void;
  onClose(): void;
}

/**
 * Confirm step of an allocation. There is no respec (D-126), so nothing is sent before the
 * second press; bulk presets cover hundreds of points, and "이 배분의 효과" is the estimate the
 * design requires. The estimate is not authority: after confirming, the snapshot decides.
 */
export function AllocationPanel({
  stat,
  stats,
  attributes,
  weapon,
  unspent,
  pending,
  onConfirm,
  onClose,
}: Props) {
  const [amount, setAmount] = useState(1);
  const shown = clampAmount(amount, unspent);
  const name = baseStatLabel(stat);
  const effects = previewAllocation(stats, attributes, stat, shown, weapon);

  return (
    <div
      role="group"
      aria-label={`${name} 배분`}
      className="flex flex-col gap-2 rounded border border-amber-300/60 bg-neutral-900 p-2"
    >
      <p className="font-semibold">
        {name} <span className="text-amber-300">+{formatCount(shown)}</span>
      </p>
      <div role="group" aria-label="배분 수" className="flex flex-wrap gap-1">
        {allocationPresets(unspent).map((p) => (
          <button
            key={p.label}
            type="button"
            aria-pressed={shown === p.amount}
            onClick={() => setAmount(p.amount)}
            className={`min-h-11 rounded border px-3 text-sm ${shown === p.amount ? 'border-amber-300 bg-neutral-700' : 'border-neutral-600'}`}
          >
            {p.label}
          </button>
        ))}
      </div>
      <label className="flex items-center gap-2 text-sm">
        <span className="text-neutral-400">직접 입력</span>
        <input
          type="number"
          inputMode="numeric"
          min={1}
          max={unspent}
          value={shown}
          onChange={(e) => setAmount(clampAmount(e.target.valueAsNumber, unspent))}
          className="min-h-11 w-28 rounded border border-neutral-600 bg-neutral-950 px-2 tabular-nums"
        />
        <span className="text-neutral-400">/ {formatCount(unspent)}</span>
      </label>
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
          onClick={() => onConfirm(shown)}
          className="min-h-11 flex-1 rounded border border-amber-300 px-3 font-semibold disabled:opacity-50"
        >
          {name} +{formatCount(shown)} 확정
        </button>
        <button type="button" onClick={onClose} className="min-h-11 px-3">
          취소
        </button>
      </div>
    </div>
  );
}
