interface Props {
  label: string;
  value: number;
  max: number;
  barClass: string;
}

export function Meter({ label, value, max, barClass }: Props) {
  const pct = max > 0 ? Math.min(100, Math.max(0, (value / max) * 100)) : 0;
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
        <div className={`h-full rounded ${barClass}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
