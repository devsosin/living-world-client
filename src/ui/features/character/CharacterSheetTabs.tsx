import type { ReactNode } from 'react';
import { SHEET_TABS, type SheetTabId } from '@/domain/tabs';
import { useUiStore } from '@/ui/hooks/useUiStore';

interface Props {
  /** Content per section; 상태 (the summary above) has none. */
  panels: Partial<Record<SheetTabId, ReactNode>>;
}

/**
 * 상태 · 가방 · 스킬 · 직업 inside the character panel (design/20, 21: "캐릭터 탭 하위"). One
 * section open at a time keeps the left column / phone character tab short.
 */
export function CharacterSheetTabs({ panels }: Props) {
  const tab = useUiStore((s) => s.sheetTab);
  const setTab = useUiStore((s) => s.setSheetTab);
  return (
    <div className="flex flex-col gap-2">
      <div role="tablist" aria-label="캐릭터 시트" className="flex border-b border-neutral-700">
        {SHEET_TABS.map((t) => (
          <button
            key={t.id}
            type="button"
            role="tab"
            id={`sheet-tab-${t.id}`}
            aria-selected={tab === t.id}
            aria-controls={`sheet-panel-${t.id}`}
            onClick={() => setTab(t.id)}
            className={`-mb-px min-h-11 flex-1 border-b-2 px-2 text-sm ${tab === t.id ? 'border-amber-300 font-bold' : 'border-transparent text-neutral-400'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {SHEET_TABS.map((t) =>
        tab === t.id && t.id !== 'status' ? (
          <div
            key={t.id}
            role="tabpanel"
            id={`sheet-panel-${t.id}`}
            aria-labelledby={`sheet-tab-${t.id}`}
          >
            {panels[t.id]}
          </div>
        ) : null,
      )}
    </div>
  );
}
