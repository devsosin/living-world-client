import { formatDistanceKm, formatTravelSeconds } from '@/domain/duration';
import { MOVE_MODE_LABELS, RUN_TRACE_HINT } from '@/domain/moveMode';
import type { MoveMode } from '@/domain/path';
import { ContinueAfterBattleToggle } from '@/ui/common/ContinueAfterBattleToggle';
import type { MoveFlow } from './useMoveFlow';

const button =
  'min-h-11 rounded border px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50';

/** Hint, then the server's path summary with Confirm / Cancel; the server's reason when refused. */
export function MovePanel({ flow }: { flow: MoveFlow }) {
  const { step, target, path, message, sending } = flow;
  if (!flow.enabled) {
    return (
      <p className="text-xs text-neutral-400">이동 중이거나 지금은 지도에서 이동할 수 없습니다.</p>
    );
  }
  if (!target) {
    return (
      <div aria-live="polite" className="text-xs">
        <p className="text-neutral-400">지도를 눌러 목적지를 고르세요.</p>
        {message && (
          <p role="alert" className="text-rose-300">
            {message}
          </p>
        )}
      </div>
    );
  }
  const where = flow.targetName ?? `(${target.x}, ${target.y})`;
  return (
    <div aria-live="polite" className="flex flex-wrap items-center gap-2 text-sm text-neutral-100">
      {step === 'loading' && <span role="status">경로를 계산하는 중… {where}</span>}
      {step === 'ready' && path && (
        <span role="status">
          {where} · {formatTravelSeconds(path.total_seconds)} ·{' '}
          {formatDistanceKm(path.total_distance_km)}
        </span>
      )}
      {step !== 'blocked' && (
        <div role="group" aria-label="이동 수단" className="flex gap-1">
          {(['walk', 'run'] as const).map((m: MoveMode) => (
            <button
              key={m}
              type="button"
              aria-pressed={flow.mode === m}
              disabled={sending}
              onClick={() => flow.setMode(m)}
              className={`${button} ${flow.mode === m ? 'border-amber-300 bg-amber-300/10 text-amber-200' : 'border-neutral-600'}`}
            >
              {MOVE_MODE_LABELS[m]}
              {flow.times[m] ? ` ${formatTravelSeconds(flow.times[m].total_seconds)}` : ''}
            </button>
          ))}
        </div>
      )}
      {flow.mode === 'run' && step !== 'blocked' && (
        <span className="basis-full text-xs text-amber-200">
          스태미나를 쓰고, 바닥나면 걷기로 바뀝니다. {RUN_TRACE_HINT}
        </span>
      )}
      {step !== 'blocked' && (
        <div className="basis-full">
          <ContinueAfterBattleToggle disabled={sending} />
        </div>
      )}
      {step === 'blocked' && (
        <span role="alert" className="text-rose-300">
          {message ?? '갈 수 없는 곳입니다.'}
        </span>
      )}
      {message && step !== 'blocked' && (
        <span role="alert" className="text-rose-300">
          {message}
        </span>
      )}
      <button
        type="button"
        disabled={step !== 'ready' || sending}
        onClick={flow.confirm}
        className={`${button} border-amber-300 bg-amber-300/10 text-amber-200`}
      >
        {sending ? '요청 중…' : '이동 확인'}
      </button>
      <button
        type="button"
        disabled={sending}
        onClick={flow.clear}
        className={`${button} border-neutral-600`}
      >
        선택 취소
      </button>
    </div>
  );
}
