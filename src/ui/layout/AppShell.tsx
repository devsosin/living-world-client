import { Suspense, useEffect } from 'react';
import { isGameTab, shownTab } from '@/domain/tabs';
import { ActionRail } from '@/ui/features/actions/ActionRail';
import { ChatPanel } from '@/ui/features/chat/ChatPanel';
import { Bestiary } from '@/ui/features/bestiary/Bestiary';
import { ArmyPanel } from '@/ui/features/character/ArmyPanel';
import { CharacterPanel } from '@/ui/features/character/CharacterPanel';
import { StatusBar } from '@/ui/features/character/StatusBar';
import { GameScreen } from '@/ui/features/game-screen/GameScreen';
import { SurroundingsPanel } from '@/ui/features/surroundings/SurroundingsPanel';
import { WorldPausedNotice } from '@/ui/features/game-screen/WorldPausedNotice';
import { SessionReplacedNotice } from '@/ui/features/game-screen/SessionReplacedNotice';
import { PlayTabs } from '@/ui/features/game-screen/PlayTabs';
import { TravelScene } from '@/ui/features/travel-scene/TravelScene';
import { PlaceCard } from '@/ui/features/place/PlaceCard';
import { DiscoveryToast } from '@/ui/features/play-log/DiscoveryToast';
import { ClassOfferNotice } from '@/ui/features/character/ClassOfferNotice';
import { GrowthNotice } from '@/ui/features/character/stats/GrowthNotice';
import { GuideCard } from '@/ui/features/game-screen/GuideCard';
import { StatPointsNotice } from '@/ui/features/character/stats/StatPointsNotice';
import { PartyBar } from '@/ui/features/party/PartyBar';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { WorldNews } from '@/ui/features/world-news/WorldNews';
import { useBattleStore } from '@/ui/hooks/useBattleStore';
import { useEventHistory } from '@/ui/hooks/useEventLog';
import { useStagingRefresh } from '@/ui/hooks/useStagingRefresh';
import { useRealtime } from '@/ui/hooks/useRealtime';
import { useDungeonScreen } from '@/ui/hooks/useDungeonScreen';
import { useDesktop } from '@/ui/hooks/useDesktop';
import { useUiStore } from '@/ui/hooks/useUiStore';
import {
  BattleRecordsSheet,
  BattleScreen,
  DialogueSheet,
  DungeonScreen,
  DungeonSummary,
  OnDemand,
  PaneFallback,
  PartySheet,
  ReplayScreen,
  ShopSheet,
  TavernSheet,
  WorldMap,
} from './lazyScreens';
import { MobileTabs } from './MobileTabs';
import { Pane } from './Pane';
import { RefPane } from './RefPane';
import { RefTabs } from './RefTabs';

/** Phone: a tall panel scrolls inside its pane (the page never scrolls); the bottom inset keeps its last row clear of the tab bar. Desktop: the left column scrolls. */
const SCROLL_ON_PHONE =
  'lg:shrink-0 max-lg:overflow-y-auto max-lg:pb-[calc(0.75rem+env(safe-area-inset-bottom))]';

export function AppShell() {
  const { reconnect } = useRealtime();
  const replaced = useUiStore((s) => s.connection === 'replaced');
  useEventHistory();
  useStagingRefresh();
  const selected = useUiStore((s) => s.mobileTab);
  const setTab = useUiStore((s) => s.setMobileTab);
  const refTab = useUiStore((s) => s.refTab);
  const playTab = useUiStore((s) => s.playTab);
  const desktop = useDesktop();
  const battleId = useBattleStore((s) => s.start?.battle_id ?? null);
  const shopOpen = useUiStore((s) => s.shopOpen);
  const tavernOpen = useUiStore((s) => s.tavernOpen);
  const partyOpen = useUiStore((s) => s.partyOpen);
  const recordsOpen = useUiStore((s) => s.recordsOpen);
  const replayOpen = useUiStore((s) => s.replayBattleId !== null);
  const inBattle = useBattleStore((s) => s.phase !== 'idle');
  const active = shownTab(selected, inBattle);
  // A battle that starts (or is resumed by a snapshot) pulls a phone user back to the play tab.
  useEffect(() => {
    if (battleId !== null) setTab('play');
  }, [battleId, setTab]);
  const gameShown = isGameTab(active);
  return (
    <>
      <div inert={replaced} className="flex h-dvh flex-col lg:block">
        <StatusBar className="lg:hidden" />
        <main
          className={`min-h-0 flex-1 lg:grid lg:h-full lg:grid-cols-[var(--split-game)_var(--split-reference)]`}
        >
          <div
            className={`${gameShown ? 'flex' : 'hidden'} h-full min-h-0 flex-col lg:flex border border-neutral-700`}
          >
            <WorldPausedNotice />
            <GameScreen
              className="flex-1"
              character={
                <Pane tab="character" active={active} className={SCROLL_ON_PHONE}>
                  <CharacterPanel />
                </Pane>
              }
              army={
                <Pane tab="army" active={active} phoneOnly className={SCROLL_ON_PHONE}>
                  {/* One mount: phone = 부대 bottom tab, desktop = 부대/전술 tab beside the log. */}
                  {!desktop && <ArmyPanel />}
                </Pane>
              }
              news={
                <div className={active === 'play' ? 'block lg:hidden' : 'hidden'}>
                  <WorldNews compact />
                </div>
              }
              log={
                <Pane tab="play" active={active} className="flex-1">
                  <PlayTabs className="max-lg:hidden" />
                  {/* Both stay mounted: the log keeps its scroll position while 부대/전술 is open (phone: the log is all this tab has). */}
                  <div
                    id="play-panel-log"
                    role="tabpanel"
                    aria-labelledby="play-tab-log"
                    className={`${playTab === 'log' || !desktop ? 'flex' : 'hidden'} min-h-0 flex-1 flex-col`}
                  >
                    <PartyBar />
                    <ClassOfferNotice />
                    <StatPointsNotice />
                    <GrowthNotice />
                    <GuideCard />
                    <TravelScene />
                    <PlaceCard />
                    <PlayLog className="flex-1" />
                    <DiscoveryToast />
                  </div>
                  <div
                    id="play-panel-army"
                    role="tabpanel"
                    aria-labelledby="play-tab-army"
                    className={`${playTab === 'army' && desktop ? 'block' : 'hidden'} min-h-0 flex-1 overflow-y-auto`}
                  >
                    {desktop && <ArmyPanel />}
                  </div>
                </Pane>
              }
              rail={<RailSlot active={active} />}
              battle={
                <OnDemand wanted={inBattle} fallback={<PaneFallback />}>
                  <BattleScreen className="flex-1" />
                </OnDemand>
              }
              dungeon={
                <Pane tab="play" active={active} className="flex-1">
                  <DungeonPane />
                </Pane>
              }
            />
          </div>
          {/* Reference area (read-only). Phone: map and bestiary are bottom tabs. lg..wide: its own tabs,
            one panel with the full column height. wide: all three stacked. */}
          <div
            className={`min-h-0 flex-col lg:h-full wide:grid wide:grid-rows-[var(--ref-news)_var(--ref-chat)_var(--ref-map)_var(--ref-surroundings)_var(--ref-bestiary)] ${gameShown ? 'hidden lg:flex wide:grid' : 'flex h-full'}`}
          >
            <RefTabs />
            <RefPane id="news" active={active} refTab={refTab}>
              <WorldNews className="flex-1" />
            </RefPane>
            <RefPane id="chat" tab="chat" active={active} refTab={refTab}>
              <ChatPanel className="flex-1" />
            </RefPane>
            <RefPane id="map" tab="map" active={active} refTab={refTab}>
              <Suspense fallback={<PaneFallback />}>
                <WorldMap className="flex-1" />
              </Suspense>
            </RefPane>
            <RefPane id="surroundings" tab="surroundings" active={active} refTab={refTab}>
              <SurroundingsPanel className="flex-1" />
            </RefPane>
            <RefPane id="bestiary" tab="bestiary" active={active} refTab={refTab}>
              <Bestiary className="flex-1" />
            </RefPane>
          </div>
        </main>
        <OnDemand wanted={shopOpen}>
          <ShopSheet />
        </OnDemand>
        <OnDemand wanted={tavernOpen}>
          <TavernSheet />
        </OnDemand>
        {/* Always mounted: it opens the dialogue session from the first snapshot. */}
        <Suspense fallback={null}>
          <DialogueSheet />
        </Suspense>
        <OnDemand wanted={partyOpen}>
          <PartySheet />
        </OnDemand>
        <OnDemand wanted={recordsOpen}>
          <BattleRecordsSheet />
        </OnDemand>
        <OnDemand wanted={replayOpen}>
          <ReplayScreen />
        </OnDemand>
        <nav className="pb-[env(safe-area-inset-bottom)] lg:hidden">
          <MobileTabs />
        </nav>
      </div>
      <SessionReplacedNotice onReconnect={reconnect} />
    </>
  );
}

/** Run screen or end-of-run summary, whichever the server state calls for. */
function DungeonPane() {
  const s = useDungeonScreen();
  if (s.screen === 'run')
    return (
      <Suspense fallback={<PaneFallback />}>
        <DungeonScreen run={s.run} />
      </Suspense>
    );
  if (s.screen === 'summary')
    return (
      <Suspense fallback={<PaneFallback />}>
        <DungeonSummary outcome={s.outcome} />
      </Suspense>
    );
  return null;
}

/** The rail belongs to the play tab on mobile (bottom area); always present on desktop. */
function RailSlot({ active }: { active: string }) {
  return (
    <div className={active === 'play' ? 'block' : 'hidden lg:block'}>
      <ActionRail />
    </div>
  );
}
