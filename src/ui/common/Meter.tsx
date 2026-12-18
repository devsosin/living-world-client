import { ratio } from '@/domain/characterView';
import { formatCount } from '@/domain/numberFormat';

interface Props {
  /** Visible label (`row`, `stacked`) and the meter's accessible name unless `meterLabel` is given. */
  label: string;
  value: number;
  max: number;
  barClass: string;
  /**
   * `row`: label, bar, numbers on one line (character sheet, army). `stacked`: label and numbers above
   * the bar (battle HUD). `bar`: the bar alone, `label` is only its accessible name (party members).
   */
  layout?: 'row' | 'stacked' | 'bar';
  /** `row`: accessible name when the visible label is abbreviated. */
  meterLabel?: string;
  /** `row`: replaces the right-hand `value/max` text. */
  display?: string;
  /** `row`: width class of the number column; wider for compact big numbers. */
  valueWidth?: string;
}

/** The game's one bar: a labelled `meter` role (screen readers get `value / max`) with a filled share. */
export function Meter({
  label,
  value,
  max,
  barClass,
  layout = 'row',
  meterLabel,
  display,
  valueWidth = 'min-w-16',
}: Props) {
  const width = `${ratio(value, max) * 100}%`;
  if (layout === 'stacked') {
    return (
      <div className="min-w-0 flex-1">
        <div className="flex justify-between text-xs">
          <span>{label}</span>
          <span>
            {value}/{max}
          </span>
        </div>
        <div
          role="meter"
          aria-label={label}
          aria-valuemin={0}
          aria-valuemax={max}
          aria-valuenow={value}
          className="h-2 rounded bg-neutral-800"
        >
          <div className={`h-full rounded ${barClass}`} style={{ width }} />
        </div>
      </div>
    );
  }
  if (layout === 'bar') {
    return (
      <div
        role="meter"
        aria-label={label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        className="h-1.5 min-w-0 flex-1 rounded bg-neutral-800"
      >
        <div className={`h-full rounded ${barClass}`} style={{ width }} />
      </div>
    );
  }
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-9 shrink-0 text-neutral-400">{label}</span>
      <div
        role="meter"
        aria-label={meterLabel ?? label}
        aria-valuemin={0}
        aria-valuemax={max}
        aria-valuenow={value}
        aria-valuetext={meterLabel && display ? meterLabel : `${value} / ${max}`}
        className="h-2 flex-1 overflow-hidden rounded bg-neutral-800"
      >
        <div className={`h-full ${barClass}`} style={{ width }} />
      </div>
      <span className={`${valueWidth} shrink-0 text-right tabular-nums`}>
        {display ?? `${formatCount(value)}/${formatCount(max)}`}
      </span>
    </div>
  );
}
