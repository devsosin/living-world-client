import { useStore } from 'zustand';
import { uiStore, type UiState } from '@/state/uiStore';

export function useUiStore<T>(selector: (s: UiState) => T): T {
  return useStore(uiStore, selector);
}
