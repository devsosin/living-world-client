import { pausedDestinationLabel, pauseReasonText } from '@/domain/rest';
import type { ActionId } from '@/domain/actions';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';

const button =
  'min-h-11 rounded border px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50';

const CHOICES: { id: ActionId; label: string; className: string }[] = [
  {
    id: 'resume_move',
    label: '계속 이동',
    className: 'border-amber-300 bg-amber-300/10 text-amber-200',
  },
  { id: 'rest', label: '휴식', className: 'border-neutral-500 hover:bg-neutral-700' },
];

/**
 * A move the server stopped after a battle: why, and the two choices. A button shows only while the
 * server offers its action; the card goes away when the next snapshot has no `paused_move`.
 */
export function PausedMoveCard() {
  const { data } = useSnapshot();
  const { submit, pending, rejection } = useGuardedSubmit();
  const paused = data?.paused_move;
  if (!data || !paused) return null;
  const choices = CHOICES.filter((c) => data.available_actions.includes(c.id));
  return (
    <section
      aria-label="멈춘 이동"
      className="mx-3 mt-3 shrink-0 rounded border border-amber-700 bg-neutral-800 p-3 text-sm lg:mt-10"
    >
      <h3 className="font-semibold text-amber-300">이동이 멈췄다</h3>
      <p className="mt-1 text-neutral-200">{pauseReasonText(paused.reason)}</p>
      <p className="text-neutral-400">목적지: {pausedDestinationLabel(paused, data.map)}</p>
      {choices.length > 0 && (
        <div className="mt-2 flex flex-wrap gap-2">
          {choices.map((c) => (
            <button
              key={c.id}
              type="button"
              disabled={pending}
              onClick={() => submit({ action_id: c.id })}
              className={`${button} ${c.className}`}
            >
              {c.label}
            </button>
          ))}
        </div>
      )}
      {pending && (
        <p role="status" className="mt-2 text-neutral-400">
          서버 확인을 기다리는 중…
        </p>
      )}
      {rejection && (
        <p role="alert" className="mt-2 text-red-400">
          {rejection}
        </p>
      )}
    </section>
  );
}
