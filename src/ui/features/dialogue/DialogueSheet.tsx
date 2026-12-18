import { StagingMark } from '@/ui/common/StagingMark';
import { useEffect, useRef } from 'react';
import { useUiStore } from '@/ui/hooks/useUiStore';
import {
  activeDialogue,
  canAnswer,
  speakerBand,
  speakerName,
  type ActiveDialogue,
} from '@/domain/dialogueView';
import type { NpcHere } from '@/domain/dialogue';
import type { ActionId } from '@/domain/actions';
import { useEventLog } from '@/ui/hooks/useEventLog';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

const btn =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-left text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * NPC 대화 (CLT-39, design/15, D-106 D): the NPC's line and the server's choices as buttons. There is
 * no text field. It opens while the server has a conversation open and changes only when a confirmed
 * `dialogue_line` / `dialogue_ended` arrives. Phone: bottom sheet; desktop: floating card at the bottom-left.
 */
export function DialogueSheet() {
  const { data } = useSnapshot();
  const log = useEventLog();
  const dismissedSeq = useUiStore((s) => s.dismissedDialogueSeq);
  // Events up to the first snapshot are history: no talk is open after a (re)connect.
  const sessionSeq = useUiStore((s) => s.dialogueSessionSeq);
  const startSession = useUiStore((s) => s.startDialogueSession);
  const first = data?.seq;
  useEffect(() => {
    if (first !== undefined) startSession(first);
  }, [first, startSession]);
  const dialogue =
    data && sessionSeq !== null
      ? activeDialogue(log, data.available_actions, {
          sessionSeq,
          dismissedSeq,
          open: data.dialogue,
        })
      : null;
  if (!data || !dialogue) return null;
  return (
    <DialogueBody dialogue={dialogue} npcs={data.npcs_here} offered={data.available_actions} />
  );
}

export function DialogueBody({
  dialogue,
  npcs,
  offered,
}: {
  dialogue: ActiveDialogue;
  npcs: readonly NpcHere[] | undefined;
  offered: readonly ActionId[];
}) {
  const { submit, pending, rejection } = useGuardedSubmit();
  const dismiss = useUiStore((s) => s.dismissDialogue);
  const { current } = dialogue;
  const name = speakerName(dialogue.npcId, npcs);
  const band = speakerBand(dialogue, npcs);
  const history = dialogue.lines.slice(0, -1);
  const firstRef = useRef<HTMLButtonElement>(null);
  // Each new line moves focus to its first answer (or the end button), so a keyboard can keep going.
  useEffect(() => firstRef.current?.focus(), [current]);
  // A talk the server already closed is only dismissed here; an open one is ended on the server.
  const end = () =>
    dialogue.finished
      ? dismiss(dialogue.endedSeq ?? 0)
      : submit({ action_id: 'dialogue_end', target_id: dialogue.dialogueId });
  const answerable = canAnswer(dialogue, offered);
  return (
    <>
      <div aria-hidden className="fixed inset-0 z-20 bg-black/50" />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="dialogue-title"
        onKeyDown={(e) => e.key === 'Escape' && !pending && end()}
        className="fixed inset-x-0 bottom-0 z-30 flex max-h-[85dvh] flex-col gap-3 overflow-y-auto rounded-t-xl border border-neutral-600 bg-neutral-900 p-4 shadow-xl lg:inset-x-auto lg:bottom-4 lg:left-4 lg:w-[26rem] lg:rounded-xl"
      >
        <h2 id="dialogue-title" className="text-base font-semibold">
          {name}
        </h2>
        {band && <p className="-mt-2 text-xs text-neutral-400">{band}</p>}
        {history.length > 0 && (
          <ol
            aria-label="앞선 대화"
            className="flex max-h-32 flex-col gap-1 overflow-y-auto text-sm text-neutral-400"
          >
            {history.map((l, i) => (
              <li key={i}>{l.line.text}</li>
            ))}
          </ol>
        )}
        <p aria-live="polite" className="text-sm leading-relaxed">
          {current.line.text}
          <StagingMark staging={current.line} />
        </p>
        {answerable ? (
          <ul aria-label="대답" className="flex flex-col gap-2">
            {current.choices.map((c, i) => (
              <li key={c.choice_id}>
                <button
                  ref={i === 0 ? firstRef : undefined}
                  type="button"
                  disabled={pending}
                  onClick={() =>
                    submit({
                      action_id: 'dialogue_choose',
                      target_id: dialogue.dialogueId,
                      choice_id: c.choice_id,
                    })
                  }
                  className={`${btn} w-full`}
                >
                  {c.label}
                </button>
              </li>
            ))}
          </ul>
        ) : null}
        {(dialogue.finished || offered.includes('dialogue_end')) && (
          <button
            ref={answerable ? undefined : firstRef}
            type="button"
            disabled={pending}
            onClick={end}
            className={`${btn} ${answerable ? 'text-neutral-300' : 'border-amber-300/70 font-semibold'}`}
          >
            {answerable ? '대화 끝내기' : '닫기'}
          </button>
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
      </div>
    </>
  );
}
