import type { ReactNode } from 'react';

import { useBattleStore } from '@/ui/hooks/useBattleStore';
import { ConnectionBadge } from './ConnectionBadge';

interface Props {
  className?: string;
  /** Panels are composed by the layout (features must not import each other). */
  character: ReactNode;
  army: ReactNode;
  /** Phone-only 세계 소식 summary (top of the play tab). */
  news: ReactNode;
  /** 주변 panel (below the character on desktop; top of the play tab on mobile). */
  nearby: ReactNode;
  log: ReactNode;
  /** Floating button group over the bottom-right corner of the log (all sizes). */
  rail: ReactNode;
  /** Replaces the whole world screen (character, log, rail) while a battle is on. */
  battle: ReactNode;
}

/**
 * Desktop: character column | play column (log with the rail floating at its bottom-right); the width
 * ratio is `--game-character : --game-play`. Mobile: the panes the layout passes in are shown
 * one tab at a time, so the DOM wrappers here collapse (`contents`).
 */
export function GameScreen({ className, character, army, news, nearby, log, rail, battle }: Props) {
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
        {news}
        {nearby}
        {army}
      </div>
      <div className="relative flex min-h-0 flex-1 flex-col">
        {log}
        <div className="pointer-events-none absolute top-2 left-2 hidden md:block">
          <ConnectionBadge />
        </div>
        <div className="pointer-events-none absolute right-2 bottom-2 z-10 flex justify-end">
          <div className="pointer-events-auto">{rail}</div>
        </div>
      </div>
    </section>
  );
}
