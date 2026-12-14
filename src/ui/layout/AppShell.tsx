import { useEffect } from 'react';
import { isGameTab, shownTab } from '@/domain/tabs';
import { BattleScreen } from '@/ui/features/battle/BattleScreen';
import { ActionRail } from '@/ui/features/actions/ActionRail';
import { Bestiary } from '@/ui/features/bestiary/Bestiary';
import { ArmyPanel } from '@/ui/features/character/ArmyPanel';
import { CharacterPanel } from '@/ui/features/character/CharacterPanel';
import { StatusBar } from '@/ui/features/character/StatusBar';
import { GameScreen } from '@/ui/features/game-screen/GameScreen';
import { NearbyPanel } from '@/ui/features/nearby/NearbyPanel';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { WorldMap } from '@/ui/features/map/WorldMap';
import { WorldNews } from '@/ui/features/world-news/WorldNews';
import { useBattleStore } from '@/ui/hooks/useBattleStore';
import { useEventHistory } from '@/ui/hooks/useEventLog';
import { useRealtime } from '@/ui/hooks/useRealtime';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { MobileTabs } from './MobileTabs';
import { Pane } from './Pane';

const border = 'border border-neutral-700';

export function AppShell() {
  useRealtime();
  useEventHistory();
  const selected = useUiStore((s) => s.mobileTab);
  const setTab = useUiStore((s) => s.setMobileTab);
  const battleId = useBattleStore((s) => s.start?.battle_id ?? null);
  const inBattle = useBattleStore((s) => s.phase !== 'idle');
  const active = shownTab(selected, inBattle);
  // A battle that starts (or is resumed by a snapshot) pulls a phone user back to the play tab.
  useEffect(() => {
    if (battleId !== null) setTab('play');
  }, [battleId, setTab]);
  const gameShown = isGameTab(active);
  return (
    <div className="flex h-dvh flex-col md:block">
      <StatusBar className="md:hidden" />
      <main className="min-h-0 flex-1 md:grid md:h-full md:grid-cols-[var(--split-game)_var(--split-reference)]">
        <div
          className={`${gameShown ? 'flex' : 'hidden'} h-full min-h-0 flex-col md:flex ${border}`}
        >
          <GameScreen
            className="flex-1"
            character={
              <Pane tab="character" active={active} className="md:shrink-0">
                <CharacterPanel />
              </Pane>
            }
            army={
              <Pane tab="army" active={active} className="md:shrink-0">
                <ArmyPanel />
              </Pane>
            }
            news={
              <div className={active === 'play' ? 'block md:hidden' : 'hidden'}>
                <WorldNews compact />
              </div>
            }
            nearby={
              <Pane tab="play" active={active} className="md:shrink-0">
                <NearbyPanel />
              </Pane>
            }
            log={
              <Pane tab="play" active={active} className="flex-1">
                <PlayLog className="flex-1" />
              </Pane>
            }
            rail={<RailSlot active={active} />}
            battle={<BattleScreen className="flex-1" />}
          />
        </div>
        {/* Reference area (read-only): stacked on desktop; map and bestiary are mobile tabs. */}
        <div
          className={`min-h-0 md:grid md:h-full md:grid-rows-[var(--ref-news)_var(--ref-map)_var(--ref-bestiary)] ${gameShown ? 'hidden md:grid' : 'h-full'}`}
        >
          <Pane active={active} className={`h-full ${border}`}>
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

/** The rail belongs to the play tab on mobile (bottom area); always present on desktop. */
function RailSlot({ active }: { active: string }) {
  return (
    <div className={active === 'play' ? 'block' : 'hidden md:block'}>
      <ActionRail />
    </div>
  );
}
