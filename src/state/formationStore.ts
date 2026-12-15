import { createStore } from 'zustand/vanilla';
import type { FormationPlacement } from '@/domain/formation';
import type { EntityId } from '@/domain/types';

/**
 * UI-only state of the formation editor: the unsaved draft and the chip being placed. The saved
 * formation is server state (snapshot `formation`) and is never copied here; `draft` is null while
 * the editor just shows the server's cells.
 */
export interface FormationEditorState {
  draft: FormationPlacement[] | null;
  setDraft(draft: FormationPlacement[] | null): void;
  /** Unit chosen to be placed (tap a chip, then a cell). */
  selected: EntityId | null;
  select(id: EntityId | null): void;
  /** Back to the server's formation. */
  reset(): void;
}

export const formationStore = createStore<FormationEditorState>()((set) => ({
  draft: null,
  setDraft: (draft) => set({ draft }),
  selected: null,
  select: (selected) => set({ selected }),
  reset: () => set({ draft: null, selected: null }),
}));
