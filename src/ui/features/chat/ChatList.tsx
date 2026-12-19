import { useCallback } from 'react';
import type { ChatChannel, ChatMessage } from '@/domain/chat';
import { sameRun } from '@/domain/chatView';
import { useChatMessages } from '@/ui/hooks/useChat';
import { useStickToBottom } from '@/ui/hooks/useStickToBottom';
import { ChatLine } from './ChatLine';

interface Props {
  channel: ChatChannel;
  /** Our own character id: our lines have no menu. */
  selfId: number | undefined;
  onMenu: (message: ChatMessage) => void;
}

/**
 * The lines of one channel, newest at the bottom (stays there unless the player scrolled up). The list
 * is capped at 200 by the cache (`appendChat`) and each row is memoised and skipped by the browser while
 * off screen, so a message costs one row render, not a re-render of the list.
 */
export function ChatList({ channel, selfId, onMenu }: Props) {
  const { data, isPending, isError, refetch } = useChatMessages(channel);
  const { ref, onScroll } = useStickToBottom(data?.length ?? 0);
  // One stable callback for every row, or the memo on `ChatLine` would never hold.
  const open = useCallback((m: ChatMessage) => onMenu(m), [onMenu]);
  return (
    <div
      ref={ref}
      onScroll={onScroll}
      tabIndex={0}
      role="log"
      aria-live="polite"
      aria-label="채팅 내용"
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain py-2"
    >
      {isPending ? <p className="px-3 text-sm text-neutral-400">불러오는 중…</p> : null}
      {isError ? (
        <p role="alert" className="px-3 text-sm text-red-300">
          채팅을 불러오지 못했다.{' '}
          <button type="button" onClick={() => void refetch()} className="min-h-11 underline">
            다시 시도
          </button>
        </p>
      ) : null}
      {data?.length === 0 ? <p className="px-3 text-sm text-neutral-400">아직 글이 없다.</p> : null}
      <ul>
        {data?.map((m, i) => (
          <ChatLine
            key={m.id}
            message={m}
            grouped={sameRun(data[i - 1], m)}
            onMenu={m.sender !== null && m.sender.character_id !== selfId ? open : undefined}
          />
        ))}
      </ul>
    </div>
  );
}
