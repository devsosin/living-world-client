import type { ReactNode } from 'react';
import type { MobileTabId, RefTabId } from '@/domain/tabs';

interface Props {
  /** Which reference tab (lg..wide) shows this pane. */
  id: RefTabId;
  /** Phone bottom tab that shows this pane; omit for panes that are not a phone tab (세계 소식). */
  tab?: MobileTabId;
  active: MobileTabId;
  refTab: RefTabId;
  children: ReactNode;
}

/**
 * One panel of the reference area. Phone: shown while its bottom tab is active. lg..wide: shown while
 * its reference tab is selected, filling the column. wide: always shown (stacked by the grid).
 * Literal class names so Tailwind can see them.
 */
export function RefPane({ id, tab, active, refTab, children }: Props) {
  const tabProps = tab
    ? { id: `panel-${tab}`, role: 'tabpanel', 'aria-labelledby': `tab-${tab}` }
    : {};
  const phone = tab !== undefined && tab === active ? 'flex' : 'hidden';
  const medium = refTab === id ? 'lg:flex' : 'lg:hidden';
  return (
    <div
      {...tabProps}
      className={`${phone} ${medium} wide:flex min-h-0 flex-1 flex-col border border-neutral-700 wide:h-full`}
    >
      {children}
    </div>
  );
}
