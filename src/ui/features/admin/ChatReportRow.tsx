import { useId, useState } from 'react';
import { CHANNEL_LABEL, type ChatMute, type ChatReport, type MuteKind } from '@/domain/chat';
import { MUTE_KIND_LABEL, MUTE_PERIODS, muteSummary } from '@/domain/chatMute';
import { ConfirmToggle } from '@/ui/common/ConfirmToggle';
import { useAdminMutation } from '@/ui/hooks/useAdmin';
import { useNow } from '@/ui/hooks/useNow';
import { Time } from './Time';

/**
 * One chat report with the operator's actions (D-193 A: a report only records; nothing happens until
 * someone here acts). Mute / suspend asks to confirm; the server writes the audit entry.
 */
export function ChatReportRow({
  report,
  mute,
}: {
  report: ChatReport;
  mute: ChatMute | undefined;
}) {
  const target = report.target_character_id;
  const [period, setPeriod] = useState<number | null>(MUTE_PERIODS[1].seconds);
  const [reason, setReason] = useState(report.reason);
  const [asking, setAsking] = useState<MuteKind | null>(null);
  const now = useNow(30_000);
  const periodId = useId();
  const reasonId = useId();
  const apply = useAdminMutation((admin, kind: MuteKind) =>
    admin.setChatMute(target, {
      kind,
      reason: reason.trim(),
      ...(kind === 'mute' && period !== null ? { duration_seconds: period } : {}),
    }),
  );
  const lift = useAdminMutation((admin, id: number) => admin.liftChatMute(id));
  const blocked = apply.isPending || lift.isPending;
  const act = (kind: MuteKind, label: string) => (
    <ConfirmToggle
      label={label}
      confirmLabel={`${label} 적용`}
      asking={asking === kind}
      disabled={blocked || reason.trim() === ''}
      onAsk={() => setAsking(kind)}
      onCancel={() => setAsking(null)}
      onConfirm={() => apply.mutate(kind, { onSettled: () => setAsking(null) })}
      className="w-32"
    />
  );
  return (
    <li className="flex flex-col gap-2 rounded border border-neutral-700 p-2 text-sm">
      <p>
        <Time iso={new Date(report.at_ms).toISOString()} />{' '}
        <span className="text-neutral-300">
          [{CHANNEL_LABEL[report.channel]}] 신고자 #{report.reporter.character_id} → 대상 #{target}
        </span>
      </p>
      <blockquote className="rounded bg-neutral-950 p-2 break-words">
        {report.message.text}
      </blockquote>
      <p className="text-neutral-300">사유: {report.reason}</p>
      {mute ? (
        <p className="flex items-center gap-2 text-amber-200" role="status">
          <span className="flex-1">
            제한 중: {muteSummary(mute, now)} ({mute.reason})
          </span>
          <button
            type="button"
            disabled={blocked}
            onClick={() => lift.mutate(target)}
            className="min-h-11 rounded bg-neutral-700 px-3 disabled:opacity-50"
          >
            해제
          </button>
        </p>
      ) : null}
      <div className="flex flex-wrap items-end gap-2">
        <div className="flex flex-col gap-1">
          <label htmlFor={periodId} className="text-xs text-neutral-300">
            음소거 기간
          </label>
          <select
            id={periodId}
            value={String(period)}
            onChange={(e) => setPeriod(e.target.value === 'null' ? null : Number(e.target.value))}
            className="min-h-11 rounded border border-neutral-600 bg-neutral-900 px-2"
          >
            {MUTE_PERIODS.map((p) => (
              <option key={p.label} value={String(p.seconds)}>
                {p.label}
              </option>
            ))}
          </select>
        </div>
        <div className="flex min-w-0 flex-1 flex-col gap-1">
          <label htmlFor={reasonId} className="text-xs text-neutral-300">
            조치 사유
          </label>
          <input
            id={reasonId}
            value={reason}
            maxLength={200}
            onChange={(e) => setReason(e.target.value)}
            className="min-h-11 rounded border border-neutral-600 bg-neutral-900 px-3"
          />
        </div>
        {act('mute', MUTE_KIND_LABEL.mute)}
        {act('suspend', MUTE_KIND_LABEL.suspend)}
      </div>
      {apply.isError || lift.isError ? (
        <p role="alert" className="text-red-300">
          처리하지 못했다. 캐릭터가 없거나 이미 풀려 있을 수 있다.
        </p>
      ) : null}
    </li>
  );
}
