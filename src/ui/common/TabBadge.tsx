/**
 * New-content badge for a tab: a small yellow dot in the tab's top-right corner, like a
 * notification badge. The tab button must be `relative`. Decorative: the tab carries
 * `aria-description` for assistive tech.
 */
export function TabBadge() {
  return (
    <span
      data-testid="tab-dot"
      aria-hidden
      className="absolute top-1.5 right-1.5 h-2.5 w-2.5 rounded-full bg-yellow-400 ring-2 ring-neutral-900"
    />
  );
}
