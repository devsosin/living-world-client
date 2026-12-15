import { PLAY_TABS } from '@/domain/tabs';
import { useUiStore } from '@/ui/hooks/useUiStore';

/** 플레이 로그 / 부대·전술 switch (desktop) above the play column. Panels are ids `play-panel-<id>`. */
export function PlayTabs({ className }: { className?: string }) {
  const selected = useUiStore((s) => s.playTab);
  const setTab = useUiStore((s) => s.setPlayTab);
  return (
    <div
      role="tablist"
      aria-label="플레이 화면 전환"
      className={`flex shrink-0 border-b border-neutral-700 ${className ?? ''}`}
    >
      {PLAY_TABS.map((t) => (
        <button
          key={t.id}
          id={`play-tab-${t.id}`}
          role="tab"
          type="button"
          aria-selected={selected === t.id}
          aria-controls={`play-panel-${t.id}`}
          onClick={() => setTab(t.id)}
          className={`-mb-px min-h-11 border-b-2 px-4 text-sm ${selected === t.id ? 'border-amber-300 bg-neutral-800 font-bold' : 'border-transparent text-neutral-300 hover:bg-neutral-800'}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
