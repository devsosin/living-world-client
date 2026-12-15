import { useStore } from 'zustand';
import { formationStore, type FormationEditorState } from '@/state/formationStore';

export function useFormationStore<T>(selector: (s: FormationEditorState) => T): T {
  return useStore(formationStore, selector);
}
