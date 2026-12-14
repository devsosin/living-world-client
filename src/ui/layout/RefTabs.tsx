import { REF_TABS } from '@/domain/tabs';
import { GameClock } from '@/ui/common/GameClock';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';

/**
 * Tabs of the right column on medium desktop widths (`lg` up to `wide`); hidden on phones (bottom
 * tabs) and on wide screens (all three panels are stacked). The clock stays here because the 세계
 * 소식 header that normally shows it is hidden while another tab is open.
 */
export function RefTabs() {
  const selected = useUiStore((s) => s.refTab);
  const setTab = useUiStore((s) => s.setRefTab);
  const { data } = useSnapshot();
  return (
    <div className="hidden shrink-0 items-center border-b border-neutral-700 lg:flex wide:hidden">
      <div role="tablist" aria-label="자료 전환" className="flex flex-1">
        {REF_TABS.map((t) => (
          <button
            key={t.id}
            role="tab"
            aria-selected={selected === t.id}
            onClick={() => setTab(t.id)}
            className={`-mb-px border-b-2 px-4 py-2 text-sm ${selected === t.id ? 'border-amber-300 bg-neutral-800 font-bold' : 'border-transparent text-neutral-300'}`}
          >
            {t.label}
          </button>
        ))}
      </div>
      {data ? <GameClock clock={data.clock} withPeriod className="px-3 text-xs" /> : null}
    </div>
  );
}
