import { MOBILE_TABS } from '@/domain/tabs';
import { useUiStore } from '@/ui/hooks/useUiStore';

export function MobileTabs() {
  const active = useUiStore((s) => s.mobileTab);
  const setTab = useUiStore((s) => s.setMobileTab);
  return (
    <div role="tablist" aria-label="화면 전환" className="flex border-t border-neutral-700">
      {MOBILE_TABS.map((t) => (
        <button
          key={t.id}
          role="tab"
          id={`tab-${t.id}`}
          aria-selected={active === t.id}
          aria-controls={`panel-${t.id}`}
          onClick={() => setTab(t.id)}
          className={`flex-1 py-3 text-sm ${active === t.id ? 'bg-neutral-800 font-bold' : ''}`}
        >
          {t.label}
        </button>
      ))}
    </div>
  );
}
