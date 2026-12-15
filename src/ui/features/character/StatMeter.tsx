import { ratio } from '@/domain/characterView';

interface Props {
  label: string;
  value: number;
  max: number;
  barClass: string;
  /** Accessible name when the visible label is abbreviated. */
  meterLabel?: string;
  /** Replaces the right-hand `value/max` text. */
  display?: string;
}

/** Bar with the numbers next to it; screen readers get a labelled meter. */
export function StatMeter({ label, value, max, barClass, meterLabel, display }: Props) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-9 shrink-0 text-neutral-400">{label}</span>
      <div
        role="meter"
        aria-label={meterLabel ?? label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={`${value} / ${max}`}
        className="h-2 flex-1 overflow-hidden rounded bg-neutral-800"
      >
        <div className={`h-full ${barClass}`} style={{ width: `${ratio(value, max) * 100}%` }} />
      </div>
      <span className="w-16 shrink-0 text-right tabular-nums">{display ?? `${value}/${max}`}</span>
    </div>
  );
}
