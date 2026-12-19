import { Suspense, type ReactNode } from 'react';

/**
 * Test stand-in for `ui/layout/lazyScreens`: the same exports, but synchronous and mounted immediately, so tests
 * that drive the store and read the DOM right away do not wait for a chunk. The real lazy path has its own test
 * (`src/ui/layout/lazyScreens.test.tsx`, which un-mocks the module).
 */
export { BattleScreen } from '@/ui/features/battle/BattleScreen';
export { DungeonScreen } from '@/ui/features/dungeon/DungeonScreen';
export { DungeonSummary } from '@/ui/features/dungeon/DungeonSummary';
export { ShopSheet } from '@/ui/features/shop/ShopSheet';
export { TavernSheet } from '@/ui/features/tavern/TavernSheet';
export { DialogueSheet } from '@/ui/features/dialogue/DialogueSheet';
export { PartySheet } from '@/ui/features/party/PartySheet';
export { BattleRecordsSheet } from '@/ui/features/replay/BattleRecordsSheet';
export { ReplayScreen } from '@/ui/features/replay/ReplayScreen';
export { WorldMap } from '@/ui/features/map/WorldMap';
export { PaneFallback } from '@/ui/layout/lazyScreens.fallback';

export function OnDemand({
  children,
}: {
  wanted: boolean;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  return <Suspense fallback={null}>{children}</Suspense>;
}
