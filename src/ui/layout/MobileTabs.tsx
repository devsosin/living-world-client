import { MOBILE_TABS, shownTab } from '@/domain/tabs';
import { TabBadge } from '@/ui/common/TabBadge';
import { useChatUnread } from '@/ui/hooks/useChat';
import { useSurroundingsAlerts } from '@/ui/hooks/useSurroundings';
import { useBattleStore } from '@/ui/hooks/useBattleStore';
import { useUiStore } from '@/ui/hooks/useUiStore';

export function MobileTabs() {
  const selected = useUiStore((s) => s.mobileTab);
  const setTab = useUiStore((s) => s.setMobileTab);
  const inBattle = useBattleStore((s) => s.phase !== 'idle');
  const active = shownTab(selected, inBattle);
  const { alert } = useSurroundingsAlerts();
  const unread = useChatUnread();
  return (
    <div role="tablist" aria-label="화면 전환" className="flex border-t border-neutral-700">
      {MOBILE_TABS.map((t) => (
        <button
          key={t.id}
          role="tab"
          aria-description={
            t.id === 'surroundings' && alert
              ? '새 소식 있음'
              : t.id === 'chat' && unread > 0
                ? `안 읽은 채팅 ${unread}`
                : undefined
          }
          id={`tab-${t.id}`}
          aria-selected={active === t.id}
          aria-controls={`panel-${t.id}`}
          onClick={() => setTab(t.id)}
          className={`relative -mt-px flex-1 border-t-2 py-3 text-sm ${active === t.id ? 'border-amber-300 bg-neutral-800 font-bold' : 'border-transparent'}`}
        >
          {t.label}
          {t.id === 'surroundings' && alert && selected !== t.id && <TabBadge />}
          {t.id === 'chat' && unread > 0 && selected !== t.id && <TabBadge />}
        </button>
      ))}
    </div>
  );
}
