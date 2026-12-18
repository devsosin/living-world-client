/** Thin 0..1 bar for a member's HP / MP (exact values are shown to party members only, D-191). */
export function RatioBar({
  label,
  ratio,
  barClass,
}: {
  label: string;
  ratio: number;
  barClass: string;
}) {
  const pct = Math.round(Math.min(1, Math.max(0, ratio)) * 100);
  return (
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={100}
      aria-valuenow={pct}
      className="h-1.5 min-w-0 flex-1 rounded bg-neutral-800"
    >
      <div className={`h-full rounded ${barClass}`} style={{ width: `${pct}%` }} />
    </div>
  );
}
