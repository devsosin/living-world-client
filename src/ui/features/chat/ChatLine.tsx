import { memo } from 'react';
import type { ChatMessage } from '@/domain/chat';
import { chatClock } from '@/domain/chatView';
import { useLongPress } from './useLongPress';

interface Props {
  message: ChatMessage;
  /** Same sender as the line above: the name is left out. */
  grouped: boolean;
  /** Menu (report / block) opens for this line; absent for server lines and our own. */
  onMenu?: (message: ChatMessage) => void;
}

/**
 * One chat line. Memoised on its props, so a new line re-renders only itself. Text is rendered as text
 * (never HTML). Player lines are told apart from the server's (world news, system): name + text vs.
 * a muted italic line. Hold (phone) or right-click opens the menu; desktop also gets a ⋯ button.
 */
export const ChatLine = memo(function ChatLine({ message, grouped, onMenu }: Props) {
  const press = useLongPress(() => onMenu?.(message));
  const { sender } = message;
  if (sender === null) {
    return (
      <li className="chat-line px-3 py-0.5 text-sm text-neutral-300 italic">
        {message.text}
        <time className="ml-2 text-xs text-neutral-500 not-italic">
          {chatClock(message.sent_at_ms)}
        </time>
      </li>
    );
  }
  return (
    <li
      {...(onMenu ? press : {})}
      className={`chat-line group flex items-start gap-2 px-3 text-sm select-none lg:select-text ${grouped ? 'pt-0' : 'pt-1.5'} ${onMenu ? 'hover:bg-neutral-800/60' : ''}`}
    >
      <p className="min-w-0 flex-1 break-words">
        {grouped ? null : <span className="mr-2 font-semibold text-sky-200">{sender.name}</span>}
        <span>{message.text}</span>
        <time className="ml-2 text-xs text-neutral-500">{chatClock(message.sent_at_ms)}</time>
      </p>
      {onMenu ? (
        <button
          type="button"
          aria-label={`${sender.name} 글 메뉴`}
          onClick={() => onMenu(message)}
          className="max-lg:hidden min-h-6 shrink-0 rounded px-2 text-neutral-400 opacity-60 group-hover:opacity-100 focus-visible:opacity-100"
        >
          ⋯
        </button>
      ) : null}
    </li>
  );
});
