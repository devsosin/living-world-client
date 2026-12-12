import type { ReactNode } from 'react';
import type { MobileTabId } from '@/domain/tabs';

interface Props {
  /** Mobile tab that shows this pane; omit for panes that exist on desktop only. */
  tab?: MobileTabId;
  active: MobileTabId;
  className?: string;
  children: ReactNode;
}

/** Shown on mobile only while its tab is active; always shown from md up. */
export function Pane({ tab, active, className, children }: Props) {
  const tabProps = tab
    ? { id: `panel-${tab}`, role: 'tabpanel', 'aria-labelledby': `tab-${tab}` }
    : {};
  const shown = tab !== undefined && tab === active;
  return (
    <div
      {...tabProps}
      className={`${shown ? 'flex' : 'hidden'} min-h-0 flex-col md:flex ${className ?? ''}`}
    >
      {children}
    </div>
  );
}
