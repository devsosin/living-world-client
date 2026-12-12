import type { ReactNode } from 'react';

import { useBattleStore } from '@/ui/hooks/useBattleStore';
import { ConnectionBadge } from './ConnectionBadge';

interface Props {
  className?: string;
  /** Panels are composed by the layout (features must not import each other). */
  character: ReactNode;
  army: ReactNode;
  log: ReactNode;
  /** Floating over the top center of the log on desktop, a bottom action area on mobile. */
  rail: ReactNode;
  /** Replaces the whole world screen (character, log, rail) while a battle is on. */
  battle: ReactNode;
}

/**
 * Desktop: character column | play column (log with the rail floating above it); the width
 * ratio is `--game-character : --game-play`. Mobile: the panes the layout passes in are shown
 * one tab at a time, so the DOM wrappers here collapse (`contents`).
 */
export function GameScreen({ className, character, army, log, rail, battle }: Props) {
  const inBattle = useBattleStore((s) => s.phase !== 'idle');
  if (inBattle) {
    return <div className={`flex min-h-0 flex-col ${className ?? ''}`}>{battle}</div>;
  }
  return (
    <section
      aria-label="게임 화면"
      className={`flex min-h-0 flex-col md:grid md:grid-cols-[var(--game-character)_var(--game-play)] ${className ?? ''}`}
    >
      <div className="contents md:flex md:min-h-0 md:flex-col md:overflow-y-auto md:border-r md:border-neutral-700">
        {character}
        {army}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {log}
        <div className="pointer-events-none absolute top-2 left-2 hidden md:block">
          <ConnectionBadge />
        </div>
        <div className="order-last px-2 pb-2 md:pointer-events-none md:absolute md:inset-x-0 md:top-2 md:flex md:justify-center md:pb-0">
          <div className="md:pointer-events-auto md:max-w-full">{rail}</div>
        </div>
      </div>
    </section>
  );
}
