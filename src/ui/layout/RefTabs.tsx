import { REF_TABS } from '@/domain/tabs';
import { TabBadge } from '@/ui/common/TabBadge';
import { GameClock } from '@/ui/common/GameClock';
import { useChatUnread } from '@/ui/hooks/useChat';
import { useSurroundingsAlerts } from '@/ui/hooks/useSurroundings';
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
  const { alert } = useSurroundingsAlerts();
  const unread = useChatUnread();
  return (
    <div className="hidden shrink-0 items-center border-b border-neutral-700 lg:flex wide:hidden">
      <div role="tablist" aria-label="자료 전환" className="flex flex-1">
        {REF_TABS.map((t) => (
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
            aria-selected={selected === t.id}
            onClick={() => setTab(t.id)}
            className={`relative -mb-px border-b-2 px-4 py-2 text-sm ${selected === t.id ? 'border-amber-300 bg-neutral-800 font-bold' : 'border-transparent text-neutral-300'}`}
          >
            {t.label}
            {t.id === 'surroundings' && alert && selected !== t.id && <TabBadge />}
            {t.id === 'chat' && unread > 0 && selected !== t.id && <TabBadge />}
          </button>
        ))}
      </div>
      {data ? <GameClock clock={data.clock} withPeriod className="px-3 text-xs" /> : null}
    </div>
  );
}
