import { useEffect, useRef, useState } from 'react';
import {
  dungeonControls,
  isRetryChoice,
  roomKindGlyph,
  roomKindLabel,
  runLog,
} from '@/domain/dungeonView';
import type { DungeonRun } from '@/domain/places';
import { AtlasIcon } from '@/ui/common/AtlasIcon';
import { useEventLog } from '@/ui/hooks/useEventLog';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { RoomMap } from './RoomMap';

const btn =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

function LeaveConfirm({ onCancel, onConfirm }: { onCancel: () => void; onConfirm: () => void }) {
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);
  return (
    <>
      <div aria-hidden className="fixed inset-0 z-20 bg-black/50" onClick={onCancel} />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="leave-title"
        aria-describedby="leave-desc"
        onKeyDown={(e) => e.key === 'Escape' && onCancel()}
        className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-3 rounded-t-xl border border-neutral-600 bg-neutral-900 p-4 shadow-xl lg:inset-x-auto lg:bottom-1/3 lg:left-1/2 lg:w-96 lg:-translate-x-1/2 lg:rounded-xl"
      >
        <h2 id="leave-title" className="text-base font-semibold">
          던전에서 물러날까요?
        </h2>
        <p id="leave-desc" className="text-sm text-neutral-300">
          이번 탐험의 진행(지나온 방)은 사라지고 다음에 입구부터 다시 시작합니다. 이미 받은 보상은
          그대로 가집니다. 재입장 대기는 없습니다.
        </p>
        <div className="flex gap-2">
          <button ref={cancel} type="button" onClick={onCancel} className={`${btn} flex-1`}>
            계속 탐험
          </button>
          <button
            type="button"
            onClick={onConfirm}
            className={`${btn} flex-1 border-red-400 text-red-300`}
          >
            물러난다
          </button>
        </div>
      </div>
    </>
  );
}

/**
 * Dungeon screen (design/22): where the run stands, the room text, trap / rest controls and the
 * cards for the next rooms. Everything shown comes from `snapshot.dungeon`; each button only
 * sends an action and the screen changes when the server confirms (no local room changes).
 * Combat rooms are fought on the battle screen, which takes this screen's place until it ends.
 */
export function DungeonScreen({ run, className }: { run: DungeonRun; className?: string }) {
  const { data } = useSnapshot();
  const log = useEventLog();
  const { submit, pending, rejection } = useGuardedSubmit();
  const [leaving, setLeaving] = useState(false);
  const logEnd = useRef<HTMLLIElement>(null);
  const lines = runLog(log, data?.catalog);
  useEffect(() => {
    logEnd.current?.scrollIntoView?.({ block: 'nearest' });
  }, [lines.length]);
  const c = dungeonControls(run, data?.available_actions ?? []);
  const room = run.current_room;
  const trapOpen = c.canResolveTrap;
  const retry = run.next_choices.some((n) => isRetryChoice(run, n));

  return (
    <section
      aria-label="던전"
      className={`flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto p-3 pb-[calc(0.75rem+env(safe-area-inset-bottom))] ${className ?? ''}`}
    >
      <header className="flex items-center gap-2">
        <AtlasIcon
          group="map"
          name="node_dungeon"
          scale={1}
          fallback={<span aria-hidden>⛰</span>}
        />
        <h2 className="flex-1 text-lg font-semibold">{run.name}</h2>
        <button
          type="button"
          disabled={!c.canLeave || pending}
          onClick={() => setLeaving(true)}
          className={btn}
        >
          물러나기
        </button>
      </header>
      <RoomMap run={run} />
      <article
        aria-label="현재 방"
        className="rounded border border-neutral-600 bg-neutral-900 p-3 text-sm"
      >
        <h3 className="mb-1 flex items-center gap-1.5 font-semibold">
          <span aria-hidden>{roomKindGlyph(room.kind)}</span>
          {roomKindLabel(room.kind)}
        </h3>
        <p className="text-neutral-200">{room.text}</p>
        {trapOpen && (
          <div role="group" aria-label="함정" className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              disabled={pending}
              onClick={() => submit({ action_id: 'resolve_trap', choice: 'attempt' })}
              className={`${btn} flex-1 border-amber-300/70`}
            >
              해제 시도
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => submit({ action_id: 'resolve_trap', choice: 'ignore' })}
              className={`${btn} flex-1`}
            >
              무시하고 지나간다
            </button>
          </div>
        )}
        {c.canRest && (
          <button
            type="button"
            disabled={pending}
            onClick={() => submit({ action_id: 'use_rest_room' })}
            className={`${btn} mt-3 w-full border-emerald-500/70`}
          >
            휴식 (한 번만)
          </button>
        )}
        {c.restSpent && (
          <p className="mt-2 text-neutral-400">이미 쉬었다. 이 방은 그냥 지나간다.</p>
        )}
      </article>
      {run.next_choices.length > 0 && (
        <section aria-label="다음 방" className="flex flex-col gap-2">
          <h3 className="text-sm font-semibold text-neutral-300">
            {retry ? '전투가 끝나지 않았다' : '어디로 갈까'}
          </h3>
          {trapOpen && (
            <p className="text-xs text-neutral-400">함정을 먼저 처리해야 앞으로 갈 수 있다.</p>
          )}
          <ul className="grid gap-2 sm:grid-cols-2">
            {run.next_choices.map((n) => (
              <li key={n.room_id}>
                <button
                  type="button"
                  disabled={!c.canChoose || trapOpen || pending}
                  onClick={() => submit({ action_id: 'choose_room', target_id: n.room_id })}
                  className={`${btn} flex h-full w-full flex-col items-start gap-0.5 py-2 text-left ${isRetryChoice(run, n) ? 'border-red-400/70' : ''}`}
                >
                  <span className="font-semibold">{n.label}</span>
                  <span className="text-xs text-neutral-400">
                    <span aria-hidden>{roomKindGlyph(n.kind)} </span>
                    {n.kind === 'unknown' ? '기척: 알 수 없음' : roomKindLabel(n.kind)}
                    {isRetryChoice(run, n) && ' · 전투가 바로 시작된다'}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {pending && (
        <p role="status" className="text-sm text-neutral-400">
          서버 확인을 기다리는 중…
        </p>
      )}
      {rejection && (
        <p role="alert" className="text-sm text-red-400">
          {rejection}
        </p>
      )}
      <section aria-label="방 기록" className="min-h-0">
        <h3 className="mb-1 text-sm font-semibold text-neutral-300">기록</h3>
        <ul aria-live="polite" className="flex flex-col gap-1 text-sm text-neutral-300">
          {lines.map((l) => (
            <li key={l.seq}>· {l.text}</li>
          ))}
          <li ref={logEnd} aria-hidden className="h-0" />
        </ul>
      </section>
      {leaving && (
        <LeaveConfirm
          onCancel={() => setLeaving(false)}
          onConfirm={() => submit({ action_id: 'leave_dungeon' }, () => setLeaving(false))}
        />
      )}
    </section>
  );
}
