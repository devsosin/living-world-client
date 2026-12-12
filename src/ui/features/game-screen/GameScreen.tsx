import type { ReactNode } from 'react';

import { useBattleStore } from '@/ui/hooks/useBattleStore';
import { ConnectionBadge } from './ConnectionBadge';

interface Props {
  className?: string;
  /** Panels are composed by the layout (features must not import each other). */
  character: ReactNode;
  log: ReactNode;
  /** Floats over the top center of the log. */
  rail: ReactNode;
  /** Replaces the whole world screen (character, log, rail) while a battle is on. */
  battle: ReactNode;
}

export function GameScreen({ className, character, log, rail, battle }: Props) {
  const inBattle = useBattleStore((s) => s.phase !== 'idle');
  if (inBattle) {
    return <div className={`flex min-h-0 flex-col ${className ?? ''}`}>{battle}</div>;
  }
  return (
    <section
      aria-label="게임 화면"
      className={`flex min-h-0 flex-col md:flex-row ${className ?? ''}`}
    >
      <div className="max-h-[35%] shrink-0 overflow-y-auto md:max-h-none md:w-72 md:border-r md:border-neutral-700">
        {character}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {log}
        <div className="pointer-events-none absolute top-2 left-2">
          <ConnectionBadge />
        </div>
        <div className="pointer-events-none absolute inset-x-0 top-2 flex justify-center px-2">
          <div className="pointer-events-auto max-w-full">{rail}</div>
        </div>
      </div>
    </section>
  );
}
