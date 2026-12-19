import { lazy, Suspense, useState, type ReactNode } from 'react';

/** Screens outside the first paint, each its own chunk (same pattern as the /admin route in app/App.tsx). */
export const BattleScreen = lazy(() =>
  import('@/ui/features/battle/BattleScreen').then((m) => ({ default: m.BattleScreen })),
);
export const DungeonScreen = lazy(() =>
  import('@/ui/features/dungeon/DungeonScreen').then((m) => ({ default: m.DungeonScreen })),
);
export const DungeonSummary = lazy(() =>
  import('@/ui/features/dungeon/DungeonSummary').then((m) => ({ default: m.DungeonSummary })),
);
export const ShopSheet = lazy(() =>
  import('@/ui/features/shop/ShopSheet').then((m) => ({ default: m.ShopSheet })),
);
export const TavernSheet = lazy(() =>
  import('@/ui/features/tavern/TavernSheet').then((m) => ({ default: m.TavernSheet })),
);
export const DialogueSheet = lazy(() =>
  import('@/ui/features/dialogue/DialogueSheet').then((m) => ({ default: m.DialogueSheet })),
);
export const PartySheet = lazy(() =>
  import('@/ui/features/party/PartySheet').then((m) => ({ default: m.PartySheet })),
);
export const BattleRecordsSheet = lazy(() =>
  import('@/ui/features/replay/BattleRecordsSheet').then((m) => ({
    default: m.BattleRecordsSheet,
  })),
);
export const ReplayScreen = lazy(() =>
  import('@/ui/features/replay/ReplayScreen').then((m) => ({ default: m.ReplayScreen })),
);
export const WorldMap = lazy(() =>
  import('@/ui/features/map/WorldMap').then((m) => ({ default: m.WorldMap })),
);

/**
 * Mounts `Screen` once `wanted` has been true (and keeps it mounted so its own close logic and state
 * behave as before). Until then the chunk is not even requested.
 */
export function OnDemand({
  wanted,
  children,
  fallback = null,
}: {
  wanted: boolean;
  children: ReactNode;
  fallback?: ReactNode;
}) {
  const [seen, setSeen] = useState(wanted);
  if (wanted && !seen) setSeen(true);
  if (!seen) return null;
  return <Suspense fallback={fallback}>{children}</Suspense>;
}

export { PaneFallback } from './lazyScreens.fallback';
