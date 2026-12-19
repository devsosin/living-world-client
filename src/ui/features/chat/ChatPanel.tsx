import { useEffect, useState } from 'react';
import {
  CHANNEL_ICON,
  CHANNEL_LABEL,
  CHAT_CHANNELS,
  isWritable,
  type ChatChannel,
  type ChatMessage,
} from '@/domain/chat';
import { unreadLabel } from '@/domain/chatView';
import { AtlasIcon } from '@/ui/common/AtlasIcon';
import { chatStore } from '@/state/chatStore';
import { useBlocked, useChatStore } from '@/ui/hooks/useChat';
import { useDesktop, useWide } from '@/ui/hooks/useDesktop';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { BlockedSheet } from './BlockedSheet';
import { ChatActionSheet } from './ChatActionSheet';
import { ChatInput } from './ChatInput';
import { ChatList } from './ChatList';

/** True while the panel is on screen: its phone tab is open, or (desktop) its reference tab / the wide stack. */
function useChatVisible(): boolean {
  const desktop = useDesktop();
  const wide = useWide();
  const mobileTab = useUiStore((s) => s.mobileTab);
  const refTab = useUiStore((s) => s.refTab);
  return desktop ? wide || refTab === 'chat' : mobileTab === 'chat';
}

/**
 * 채팅: world news, region, party and system channels (design/12). Player lines are told apart from the
 * server's. Unread lines of a channel not on screen show as a count on its tab and a dot on the screen tab.
 */
export function ChatPanel({ className }: { className?: string }) {
  const channel = useChatStore((s) => s.channel);
  const setChannel = useChatStore((s) => s.setChannel);
  const unread = useChatStore((s) => s.unread);
  const visible = useChatVisible();
  const selfId = useSnapshot().data?.character.id;
  const blocked = useBlocked();
  const [target, setTarget] = useState<ChatMessage | null>(null);
  const [listOpen, setListOpen] = useState(false);

  useEffect(() => {
    chatStore.getState().setVisible(visible);
    return () => chatStore.getState().setVisible(false);
  }, [visible]);

  return (
    <section aria-label="채팅" className={`flex min-h-0 flex-col ${className ?? ''}`}>
      <div className="flex shrink-0 items-center border-b border-neutral-700">
        <div role="tablist" aria-label="채팅 채널" className="flex min-w-0 flex-1 overflow-x-auto">
          {CHAT_CHANNELS.map((c: ChatChannel) => (
            <button
              key={c}
              role="tab"
              type="button"
              aria-selected={channel === c}
              onClick={() => setChannel(c)}
              className={`-mb-px min-h-11 border-b-2 px-3 text-sm whitespace-nowrap ${channel === c ? 'border-amber-300 font-bold' : 'border-transparent text-neutral-300'}`}
            >
              <AtlasIcon
                group="ui"
                name={CHANNEL_ICON[c]}
                scale={0.5}
                fallback={null}
                className="mr-1"
              />
              {CHANNEL_LABEL[c]}
              {unread[c] && channel !== c ? (
                <span
                  aria-label={`안 읽은 글 ${unreadLabel(unread[c])}`}
                  className="ml-1 rounded-full bg-yellow-400 px-1.5 text-xs font-bold text-neutral-900"
                >
                  {unreadLabel(unread[c])}
                </span>
              ) : null}
            </button>
          ))}
        </div>
        <button
          type="button"
          onClick={() => setListOpen(true)}
          className="min-h-11 shrink-0 px-3 text-xs text-neutral-300"
        >
          <AtlasIcon group="ui" name="icon_block" scale={0.5} fallback={null} className="mr-1" />
          차단 {blocked.length}
        </button>
      </div>
      <ChatList channel={channel} selfId={selfId} onMenu={setTarget} />
      {isWritable(channel) ? (
        <ChatInput key={channel} channel={channel} label={CHANNEL_LABEL[channel]} />
      ) : (
        <p className="shrink-0 border-t border-neutral-700 px-3 py-2 text-xs text-neutral-400">
          {CHANNEL_LABEL[channel]} 채널은 읽기 전용이다.
        </p>
      )}
      {target ? <ChatActionSheet message={target} onClose={() => setTarget(null)} /> : null}
      {listOpen ? <BlockedSheet onClose={() => setListOpen(false)} /> : null}
    </section>
  );
}
