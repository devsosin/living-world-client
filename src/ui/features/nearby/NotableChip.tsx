import { NOTABLE_LABEL } from '@/domain/variant';

/** "특이한 개체" hint on a near monster group: mark and word, never colour alone. */
export function NotableChip() {
  return (
    <span className="shrink-0 rounded border border-fuchsia-400/70 bg-fuchsia-950/60 px-1.5 py-0.5 text-xs font-semibold text-fuchsia-200">
      <span aria-hidden>✦ </span>
      {NOTABLE_LABEL}
    </span>
  );
}
