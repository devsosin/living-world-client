import { useEffect, type ReactNode } from 'react';
import { formatDistanceKm, formatTravelSeconds } from '@/domain/duration';
import { MOVE_MODE_LABELS, RUN_TRACE_HINT } from '@/domain/moveMode';
import type { MoveMode } from '@/domain/path';
import { CancelMoveButton } from '@/ui/common/CancelMoveButton';
import { ContinueAfterBattleToggle } from '@/ui/common/ContinueAfterBattleToggle';
import type { PopupPlacement } from './MapSvg';
import type { MoveFlow } from './useMoveFlow';

const button =
  'min-h-11 rounded border px-3 text-sm font-semibold disabled:cursor-not-allowed disabled:opacity-50';

/** One fixed line under the map (its height never changes): the hint or the server's refusal. */
export function MoveHint({ flow }: { flow: MoveFlow }) {
  const { target, message } = flow;
  return (
    <div aria-live="polite" className="min-h-4 text-xs">
      {!flow.enabled ? (
        <p className="text-neutral-400">지금은 지도에서 이동할 수 없습니다.</p>
      ) : (
        <>
          <p className="text-neutral-400">
            {target
              ? '고른 목적지는 지도 위 카드에서 확인하세요.'
              : '지도를 눌러 목적지를 고르세요.'}
          </p>
          {!target && message && (
            <p role="alert" className="text-rose-300">
              {message}
            </p>
          )}
        </>
      )}
    </div>
  );
}

const CARD_W = 288;
/** Maps narrower than this show the popup as a bottom sheet instead of a card by the node. */
const SHEET_BELOW = 300;
const GAP = 14;

/**
 * Floating card by the chosen destination (bottom sheet on a narrow map) with the server's path
 * summary, travel mode, Confirm and Close. It sits over the map, so the map never resizes or moves.
 */
export function MovePopup({
  flow,
  placement,
  children,
  canCancel = false,
  onCancel,
  cancelDisabled = false,
  cancelError = null,
}: {
  flow: MoveFlow;
  /** The server offers `cancel_move` (the character is moving): shown beside the move action. */
  canCancel?: boolean;
  onCancel?: () => void;
  cancelDisabled?: boolean;
  cancelError?: string | null;
  placement: PopupPlacement;
  /** Extra info about the chosen place, shown under the move controls. */
  children?: ReactNode;
}) {
  const { clear, sending } = flow;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !sending) clear();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [clear, sending]);
  // A tap outside the popup and the map closes it (taps on the map re-target; drags never reach here).
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = e.target instanceof Element ? e.target : null;
      if (sending || !el) return;
      if (el.closest('[data-testid="move-popup"], [role="group"][aria-label="월드 지도"]')) return;
      clear();
    };
    document.addEventListener('pointerdown', onDown);
    return () => document.removeEventListener('pointerdown', onDown);
  }, [clear, sending]);
  const { anchor, width, height } = placement;
  const sheet = width < SHEET_BELOW || !anchor;
  let style: React.CSSProperties;
  if (sheet || !anchor) {
    style = {};
  } else {
    const left = Math.min(Math.max(anchor.x - CARD_W / 2, 4), Math.max(4, width - CARD_W - 4));
    const above = anchor.y > height / 2;
    style = above ? { left, bottom: height - anchor.y + GAP } : { left, top: anchor.y + GAP };
  }
  return (
    <div
      role="dialog"
      aria-label="이동 정보"
      data-testid="move-popup"
      data-placement={sheet ? 'sheet' : 'card'}
      style={style}
      className={`absolute z-10 overflow-y-auto border border-neutral-600 bg-neutral-900/95 p-2 shadow-lg backdrop-blur-sm ${sheet ? 'inset-x-0 bottom-0 max-h-[70%] rounded-t-lg border-x-0 border-b-0' : 'max-h-[calc(100%-8px)] w-72 rounded-lg'}`}
    >
      <MoveDetails flow={flow} />
      {canCancel && onCancel && (
        <div className="mt-2 flex flex-wrap items-center gap-2">
          <CancelMoveButton disabled={cancelDisabled} onCancel={onCancel} />
          {cancelError && (
            <span role="alert" className="text-xs text-rose-300">
              {cancelError}
            </span>
          )}
        </div>
      )}
      {children && <div className="mt-2 border-t border-neutral-700 pt-2">{children}</div>}
    </div>
  );
}

function MoveDetails({ flow }: { flow: MoveFlow }) {
  const { step, target, path, message, sending } = flow;
  if (!target) return null;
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
        {sending ? '요청 중…' : '여기로 이동'}
      </button>
      <button
        type="button"
        disabled={sending}
        onClick={flow.clear}
        className={`${button} border-neutral-600`}
      >
        닫기
      </button>
    </div>
  );
}
