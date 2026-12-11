import type { ReactNode } from 'react';

interface Props {
  className?: string;
  /** Panels are composed by the layout (features must not import each other). */
  children?: ReactNode;
}

export function GameScreen({ className, children }: Props) {
  return (
    <section aria-label="게임 화면" className={`overflow-y-auto ${className ?? ''}`}>
      {children}
    </section>
  );
}
