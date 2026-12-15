import type { ReactNode } from 'react';
import type { MobileTabId } from '@/domain/tabs';

interface Props {
  /** Mobile tab that shows this pane; omit for panes that exist on desktop only. */
  tab?: MobileTabId;
  active: MobileTabId;
  className?: string;
  /** Phone only: never shown from lg up (its content lives elsewhere on desktop). */
  phoneOnly?: boolean;
  children: ReactNode;
}

/** Shown on mobile only while its tab is active; always shown from lg up. */
export function Pane({ tab, active, className, phoneOnly, children }: Props) {
  const tabProps = tab
    ? { id: `panel-${tab}`, role: 'tabpanel', 'aria-labelledby': `tab-${tab}` }
    : {};
  const shown = tab !== undefined && tab === active;
  return (
    <div
      {...tabProps}
      className={`${shown ? 'flex' : 'hidden'} min-h-0 flex-col ${phoneOnly ? 'lg:hidden' : 'lg:flex'} ${className ?? ''}`}
    >
      {children}
    </div>
  );
}
