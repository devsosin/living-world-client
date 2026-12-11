import { createStore } from 'zustand/vanilla';
import type { MobileTabId } from '@/domain/tabs';

/** UI-only state. Server state belongs to TanStack Query / the socket, never here. */
export interface UiState {
  mobileTab: MobileTabId;
  setMobileTab(tab: MobileTabId): void;
  /** Floating action rail expanded. */
  railOpen: boolean;
  setRailOpen(open: boolean): void;
}

export const uiStore = createStore<UiState>()((set) => ({
  mobileTab: 'game',
  setMobileTab: (mobileTab) => set({ mobileTab }),
  railOpen: true,
  setRailOpen: (railOpen) => set({ railOpen }),
}));
