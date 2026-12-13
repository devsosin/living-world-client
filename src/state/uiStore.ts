import { createStore } from 'zustand/vanilla';
import type { MobileTabId } from '@/domain/tabs';
import type { ConnectionStatus } from '@/domain/types';

/** UI-only state. Server state belongs to TanStack Query / the socket, never here. */
export interface UiState {
  mobileTab: MobileTabId;
  setMobileTab(tab: MobileTabId): void;
  /** Floating action rail expanded. */
  railOpen: boolean;
  setRailOpen(open: boolean): void;
  /** 주변 panel expanded (default open). */
  nearbyOpen: boolean;
  setNearbyOpen(open: boolean): void;
  /** WebSocket link state (client-side fact, not game state). */
  connection: ConnectionStatus;
  setConnection(status: ConnectionStatus): void;
}

export const uiStore = createStore<UiState>()((set) => ({
  mobileTab: 'play',
  setMobileTab: (mobileTab) => set({ mobileTab }),
  railOpen: false,
  setRailOpen: (railOpen) => set({ railOpen }),
  nearbyOpen: true,
  setNearbyOpen: (nearbyOpen) => set({ nearbyOpen }),
  connection: 'idle',
  setConnection: (connection) => set({ connection }),
}));
