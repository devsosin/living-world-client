import { useId, useState, type SubmitEvent } from 'react';
import { CHAT_REASON_MAX, type ChatMessage } from '@/domain/chat';
import { AtlasIcon } from '@/ui/common/AtlasIcon';
import { ConfirmToggle } from '@/ui/common/ConfirmToggle';
import { Sheet } from '@/ui/common/Sheet';
import { useReportChat, useSetBlocked } from '@/ui/hooks/useChat';

const REASONS = ['욕설·비방', '도배', '광고', '기타'] as const;

const btn =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * Menu of one player line (opened by hold / right-click / ⋯): report it or block its sender. A report is
 * a record only (D-193 A) and says so; blocking hides the sender for this player and is undone from the
 * 차단 목록. Both are server calls; the sheet shows the server's answer.
 */
export function ChatActionSheet({
  message,
  onClose,
}: {
  message: ChatMessage;
  onClose: () => void;
}) {
  const report = useReportChat();
  const block = useSetBlocked();
  const [reason, setReason] = useState('');
  const [asking, setAsking] = useState(false);
  const reasonId = useId();
  const sender = message.sender;
  if (!sender) return null;
  const valid = reason.trim().length > 0;

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    if (valid && !report.isPending) report.mutate({ message, reason: reason.trim() });
  }

  return (
    <Sheet title={sender.name} onClose={onClose}>
      <blockquote className="rounded border border-neutral-700 bg-neutral-950 p-2 text-sm break-words text-neutral-300">
        {message.text}
      </blockquote>
      {report.isSuccess ? (
        <p role="status" className="text-sm">
          신고를 접수했다. 운영자가 확인하며, 바로 제재되지는 않는다.
        </p>
      ) : (
        <form onSubmit={submit} className="flex flex-col gap-2">
          <label htmlFor={reasonId} className="text-sm font-semibold">
            신고 사유
          </label>
          <div className="flex flex-wrap gap-1">
            {REASONS.map((r) => (
              <button key={r} type="button" onClick={() => setReason(r)} className={btn}>
                {r}
              </button>
            ))}
          </div>
          <input
            id={reasonId}
            value={reason}
            maxLength={CHAT_REASON_MAX}
            onChange={(e) => setReason(e.target.value)}
            className="min-h-11 rounded border border-neutral-600 bg-neutral-950 px-3 text-base"
          />
          <button
            type="submit"
            disabled={!valid || report.isPending}
            className={`${btn} border-amber-300 text-amber-200`}
          >
            <AtlasIcon group="ui" name="icon_report" scale={0.5} fallback={null} className="mr-1" />
            신고하기
          </button>
          {report.isError ? (
            <p role="alert" className="text-sm text-red-300">
              신고하지 못했다. 이미 사라진 글일 수 있다.
            </p>
          ) : null}
        </form>
      )}
      <ConfirmToggle
        label={`${sender.name} 차단`}
        confirmLabel="차단"
        asking={asking}
        disabled={block.isPending}
        onAsk={() => setAsking(true)}
        onCancel={() => setAsking(false)}
        onConfirm={() =>
          block.mutate({ characterId: sender.character_id, blocked: true }, { onSuccess: onClose })
        }
        className="w-full"
      />
      {block.isError ? (
        <p role="alert" className="text-sm text-red-300">
          차단하지 못했다. 계정이 없는 캐릭터는 차단할 수 없다.
        </p>
      ) : null}
    </Sheet>
  );
}
