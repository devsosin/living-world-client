import { useState } from 'react';
import type { Party } from '@/domain/party';
import { moveSummary, type ReadyState } from '@/domain/partyView';
import { AtlasIcon } from '@/ui/common/AtlasIcon';
import { ConfirmToggle } from '@/ui/common/ConfirmToggle';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { Countdown } from './Countdown';

const READY_TEXT: Record<ReadyState, string> = {
  ready: '준비',
  waiting: '대기 중',
  offline: '오프라인',
};
/** `ui` atlas icon of a ready state; waiting has none (text only). */
const READY_ICON: Partial<Record<ReadyState, string>> = {
  ready: 'icon_ready',
  offline: 'icon_offline',
};
const READY_TONE: Record<ReadyState, string> = {
  ready: 'border-emerald-400/60 text-emerald-300',
  waiting: 'border-neutral-600 text-neutral-300',
  offline: 'border-neutral-700 text-neutral-500',
};
const btn =
  'min-h-11 rounded border px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50';

/**
 * 파티 공동 이동 (design/12 D-187): the leader's proposal as a 30 s ready check (who is ready, 준비
 * / 준비 취소), then — once the party left — the shared pace (the slowest member's) and 따로 가기.
 * Everything shown is the server's `party.move`; answers are actions and the card changes only
 * when the next snapshot confirms them.
 */
export function PartyMoveCard({
  party,
  me,
  className,
}: {
  party: Party;
  me: number;
  className?: string;
}) {
  const { data } = useSnapshot();
  const { submit, pending, rejection } = useGuardedSubmit();
  const [askSplit, setAskSplit] = useState(false);
  const move = party.move;
  const summary = moveSummary(party, me);
  if (!move || !summary || !data) return null;
  const offered = data.available_actions;
  return (
    <section
      aria-label="파티 이동"
      className={`flex flex-col gap-2 rounded border border-amber-300/50 bg-amber-950/20 p-2 text-sm ${className ?? ''}`}
    >
      {summary.phase === 'ready_check' ? (
        <>
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1">
              <span className="font-semibold text-amber-200">{summary.proposer}</span>
              <span>의 이동 제안 · {summary.where}</span>
            </p>
            {move.deadline_ms !== undefined && (
              <Countdown expiresAtMs={move.deadline_ms} className="text-amber-200" />
            )}
          </div>
          <p className="text-xs text-neutral-300">
            시간이 지나면 준비한 사람만 출발하고, 나머지는 제자리에 남습니다. 파티 속도{' '}
            {summary.speed}
          </p>
          <ul aria-label="준비 상태" className="flex flex-wrap gap-1">
            {summary.rows.map((r) => (
              <li
                key={r.name}
                className={`rounded border px-2 py-0.5 text-xs ${READY_TONE[r.state]}`}
              >
                <AtlasIcon
                  group="ui"
                  name={READY_ICON[r.state]}
                  scale={0.5}
                  fallback={null}
                  className="mr-1"
                />
                {r.name} {READY_TEXT[r.state]}
              </li>
            ))}
          </ul>
          {offered.includes('party_ready') && (
            <button
              type="button"
              disabled={pending}
              aria-pressed={summary.iAmReady}
              onClick={() =>
                submit({
                  action_id: 'party_ready',
                  target_id: move.move_id,
                  ready: !summary.iAmReady,
                })
              }
              className={`${btn} ${summary.iAmReady ? 'border-neutral-500' : 'border-amber-300 bg-amber-300/10 text-amber-200'}`}
            >
              {summary.iAmReady ? '준비 취소' : '준비'}
            </button>
          )}
        </>
      ) : (
        <>
          <p>
            <span className="font-semibold text-amber-200">파티 이동 중</span>
            <span> · {summary.where}</span>
          </p>
          <p className="text-xs text-neutral-300">
            파티 속도 {summary.speed}
            {summary.stayed.length > 0 && ` · 제자리에 남은 사람: ${summary.stayed.join(', ')}`}
          </p>
          {offered.includes('party_split') && (
            <ConfirmToggle
              className="self-end"
              label="따로 가기"
              confirmLabel="따로 가기 확인"
              asking={askSplit}
              disabled={pending}
              onAsk={() => setAskSplit(true)}
              onCancel={() => setAskSplit(false)}
              onConfirm={() =>
                submit({ action_id: 'party_split', target_id: move.move_id }, () =>
                  setAskSplit(false),
                )
              }
            />
          )}
        </>
      )}
      {rejection && (
        <p role="alert" className="text-xs text-rose-300">
          {rejection}
        </p>
      )}
    </section>
  );
}
