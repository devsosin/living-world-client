import { useEffect, type ReactNode } from 'react';
import type { MobileTabId } from '@/domain/tabs';
import { BattleScreen } from '@/ui/features/battle/BattleScreen';
import { ActionRail } from '@/ui/features/actions/ActionRail';
import { Bestiary } from '@/ui/features/bestiary/Bestiary';
import { CharacterPanel } from '@/ui/features/character/CharacterPanel';
import { GameScreen } from '@/ui/features/game-screen/GameScreen';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { WorldMap } from '@/ui/features/map/WorldMap';
import { WorldNews } from '@/ui/features/world-news/WorldNews';
import { useBattleStore } from '@/ui/hooks/useBattleStore';
import { useRealtime } from '@/ui/hooks/useRealtime';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { MobileTabs } from './MobileTabs';

const border = 'border border-neutral-700';

/** A panel is shown on mobile only when its tab is active; always shown from md up. */
function Pane({
  tab,
  active,
  className,
  children,
}: {
  tab: MobileTabId;
  active: MobileTabId;
  className?: string;
  children: ReactNode;
}) {
  return (
    <div
      id={`panel-${tab}`}
      role="tabpanel"
      aria-labelledby={`tab-${tab}`}
      className={`${tab === active ? 'flex' : 'hidden'} min-h-0 flex-col md:flex ${className ?? ''}`}
    >
      {children}
    </div>
  );
}

export function AppShell() {
  useRealtime();
  const active = useUiStore((s) => s.mobileTab);
  const setTab = useUiStore((s) => s.setMobileTab);
  const battleId = useBattleStore((s) => s.start?.battle_id ?? null);
  // A battle that starts (or is resumed by a snapshot) pulls a phone user back to the game tab.
  useEffect(() => {
    if (battleId !== null) setTab('game');
  }, [battleId, setTab]);
  return (
    <div className="flex h-dvh flex-col md:block">
      <main className="min-h-0 flex-1 md:grid md:h-full md:grid-cols-[var(--split-game)_var(--split-reference)]">
        <Pane tab="game" active={active} className={`h-full ${border}`}>
          <GameScreen
            className="flex-1"
            character={<CharacterPanel />}
            log={<PlayLog className="flex-1" />}
            rail={<ActionRail />}
            battle={<BattleScreen className="flex-1" />}
          />
        </Pane>
        {/* Reference area: stacked on desktop, one tab each on mobile. */}
        <div
          className={`min-h-0 md:grid md:h-full md:grid-rows-[var(--ref-news)_var(--ref-map)_var(--ref-bestiary)] ${active === 'game' ? 'hidden md:grid' : 'h-full'}`}
        >
          <Pane tab="news" active={active} className={`h-full ${border}`}>
            <WorldNews className="flex-1" />
          </Pane>
          <Pane tab="map" active={active} className={`h-full ${border}`}>
            <WorldMap className="flex-1" />
          </Pane>
          <Pane tab="bestiary" active={active} className={`h-full ${border}`}>
            <Bestiary className="flex-1" />
          </Pane>
        </div>
      </main>
      <nav className="md:hidden">
        <MobileTabs />
      </nav>
    </div>
  );
}
