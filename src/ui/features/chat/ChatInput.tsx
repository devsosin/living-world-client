import { useEffect, useId, useRef, useState, type SubmitEvent } from 'react';
import { isWorldPaused, WORLD_PAUSED_TEXT } from '@/application/worldPause';
import { chatNotice, type ChatNotice } from '@/application/chatErrors';
import { CHAT_TEXT_MAX, type WritableChannel } from '@/domain/chat';
import { sendable } from '@/domain/chatView';
import { NoticeStrip } from '@/ui/common/NoticeStrip';
import { useSendChat } from '@/ui/hooks/useChat';
import { useWorldPaused } from '@/ui/hooks/useWorldPaused';

/** Past this many characters the counter shows. */
const COUNTER_FROM = 150;

/**
 * Send box of a writable channel. Enter sends; the text stays when the server refuses (muted, too fast)
 * and the reason shows above the box. Nothing is drawn until the server's answer arrives.
 */
export function ChatInput({ channel, label }: { channel: WritableChannel; label: string }) {
  const [text, setText] = useState('');
  const [notice, setNotice] = useState<ChatNotice | null>(null);
  const send = useSendChat();
  const paused = useWorldPaused();
  const inputId = useId();
  const box = useRef<HTMLFormElement>(null);
  const settle = useRef<ReturnType<typeof setTimeout>>(undefined);
  useEffect(() => () => clearTimeout(settle.current), []);

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = text.trim();
    if (!sendable(value) || send.isPending || paused) return;
    send.mutate(
      { channel, text: value },
      {
        onSuccess: () => {
          setText('');
          setNotice(null);
        },
        // A pause is shown from the shared pause note (below), not as a send failure.
        onError: (error) => setNotice(isWorldPaused(error) ? null : chatNotice(error)),
      },
    );
  }

  return (
    <>
      {paused ? (
        <NoticeStrip tone="amber" role="status" className="border-t">
          {WORLD_PAUSED_TEXT}
        </NoticeStrip>
      ) : notice ? (
        <NoticeStrip tone="amber" role="alert" className="border-t">
          {notice.text}
        </NoticeStrip>
      ) : null}
      <form
        ref={box}
        onSubmit={submit}
        className="flex shrink-0 items-center gap-2 border-t border-neutral-700 bg-neutral-900 p-2"
      >
        <label htmlFor={inputId} className="sr-only">
          {label} 채팅 입력
        </label>
        <input
          id={inputId}
          value={text}
          maxLength={CHAT_TEXT_MAX}
          enterKeyHint="send"
          autoComplete="off"
          placeholder={`${label}에 말하기`}
          onChange={(e) => {
            setText(e.target.value);
            if (notice) setNotice(null);
          }}
          // The soft keyboard resizes the viewport a moment after focus: keep the box in view.
          onFocus={() => {
            clearTimeout(settle.current);
            settle.current = setTimeout(
              () => box.current?.scrollIntoView({ block: 'nearest' }),
              300,
            );
          }}
          // 16px: iOS Safari zooms the page into any smaller input.
          className="min-h-11 min-w-0 flex-1 rounded border border-neutral-600 bg-neutral-950 px-3 text-base"
        />
        {text.length >= COUNTER_FROM ? (
          <span className="text-xs text-neutral-400" aria-hidden>
            {text.length}/{CHAT_TEXT_MAX}
          </span>
        ) : null}
        <button
          type="submit"
          disabled={!sendable(text) || send.isPending || paused}
          className="min-h-11 rounded bg-amber-300 px-4 text-sm font-semibold text-neutral-900 disabled:opacity-50"
        >
          보내기
        </button>
      </form>
    </>
  );
}
