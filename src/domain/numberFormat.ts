/** Number formatting for values that reach the millions at level 999 (design/33 "표시"). */

const GROUPED = new Intl.NumberFormat('ko-KR');

/** Digit grouping: 1234567 → "1,234,567". Non-finite input shows "-". */
export function formatCount(n: number): string {
  return Number.isFinite(n) ? GROUPED.format(Math.trunc(n)) : '-';
}

/** Signed grouping: "+1,200" / "-30" / "0". */
export function formatSigned(n: number): string {
  if (!Number.isFinite(n) || n === 0) return formatCount(n === 0 ? 0 : n);
  return `${n > 0 ? '+' : '-'}${formatCount(Math.abs(n))}`;
}

const UNITS: readonly [number, string][] = [
  [1e8, '억'],
  [1e4, '만'],
];

/**
 * Short Korean form for tight spots: 1.33억, 52.9만; below 10,000 it is the grouped number.
 * Two significant decimals at most, trailing zeros dropped. The full value belongs in a tooltip
 * or `aria-label` (see `formatCount`).
 */
export function formatCompact(n: number): string {
  if (!Number.isFinite(n)) return '-';
  const abs = Math.abs(n);
  for (const [size, unit] of UNITS) {
    if (abs >= size) {
      const scaled = Math.round((abs / size) * 100) / 100;
      return `${n < 0 ? '-' : ''}${String(scaled)}${unit}`;
    }
  }
  return formatCount(n);
}
