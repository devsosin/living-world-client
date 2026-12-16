import { useId, useState } from 'react';
import { actionLabel } from '@/domain/actionView';
import type { ActionId } from '@/domain/actions';
import type { Unit } from '@/domain/army';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { ConfirmToggle } from '@/ui/common/ConfirmToggle';

const buttonClass =
  'min-h-11 rounded border border-neutral-500 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * Release (방생) and feed (급식) of one army unit. A button shows only while the server offers its
 * action (`snapshot.available_actions`); feeding is for captured monsters only. Nothing changes on
 * screen until the next snapshot confirms it.
 */
export function UnitActions({ unit, offered }: { unit: Unit; offered: readonly ActionId[] }) {
  // `can_feed` (server) decides whether the button works; servers without it fall back to the offered action.
  const showFeed =
    unit.kind.type === 'captured_monster' &&
    (unit.can_feed !== undefined || offered.includes('feed_unit'));
  const canFeed = showFeed && (unit.can_feed ?? true);
  // Mercenaries are dismissed (해고), never released; release is for captured monsters and soldiers.
  const isMercenary = unit.kind.type === 'mercenary';
  const canRelease = !isMercenary && offered.includes('release_unit');
  const canDismiss = isMercenary && offered.includes('dismiss_unit');
  if (!showFeed && !canRelease && !canDismiss) return null;
  return (
    <UnitButtons
      unit={unit}
      showFeed={showFeed}
      canFeed={canFeed}
      canRelease={canRelease}
      canDismiss={canDismiss}
    />
  );
}

function UnitButtons({
  unit,
  showFeed,
  canFeed,
  canRelease,
  canDismiss,
}: {
  unit: Unit;
  showFeed: boolean;
  canFeed: boolean;
  canRelease: boolean;
  canDismiss: boolean;
}) {
  const { submit, pending, rejection } = useGuardedSubmit();
  const [confirming, setConfirming] = useState(false);
  const [dismissing, setDismissing] = useState(false);
  const target_id = String(unit.id);
  const reasonId = useId();
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        {showFeed && (
          <button
            type="button"
            disabled={pending || !canFeed}
            aria-describedby={canFeed ? undefined : reasonId}
            onClick={() => submit({ action_id: 'feed_unit', target_id })}
            className={buttonClass}
          >
            {actionLabel('feed_unit')}
            <span className="sr-only"> {unit.name}</span>
          </button>
        )}
        {canRelease && !confirming && (
          <button
            type="button"
            disabled={pending}
            onClick={() => setConfirming(true)}
            className={buttonClass}
          >
            {actionLabel('release_unit')}
            <span className="sr-only"> {unit.name}</span>
          </button>
        )}
        {canRelease && confirming && (
          <div
            role="group"
            aria-label={`${unit.name} 방생 확인`}
            className="flex flex-wrap items-center gap-2"
          >
            <span className="text-neutral-300">방생할까요? 되돌릴 수 없습니다.</span>
            <button
              type="button"
              onClick={() => setConfirming(false)}
              className="min-h-11 rounded px-3 text-neutral-400 hover:bg-neutral-700"
            >
              취소
            </button>
            <button
              type="button"
              disabled={pending}
              onClick={() => {
                setConfirming(false);
                submit({ action_id: 'release_unit', target_id });
              }}
              className={`${buttonClass} border-red-400/70`}
            >
              확인
            </button>
          </div>
        )}
        {canDismiss && (
          <ConfirmToggle
            label={`${actionLabel('dismiss_unit')} ${unit.name}`}
            confirmLabel="해고 확인"
            asking={dismissing}
            disabled={pending}
            onAsk={() => setDismissing(true)}
            onCancel={() => setDismissing(false)}
            onConfirm={() => {
              setDismissing(false);
              submit({ action_id: 'dismiss_unit', target_id });
            }}
            className="w-44"
          />
        )}
        {canDismiss && dismissing && (
          <p className="text-xs text-neutral-400">계약금은 돌려받지 못해요.</p>
        )}
        {showFeed && !canFeed && (
          <p id={reasonId} className="text-xs text-neutral-400">
            지금은 급식할 수 없습니다: 식량이 없거나, 부상 중이거나, 오늘 이미 먹였습니다.
          </p>
        )}
        {showFeed && canFeed && (
          <p className="text-xs text-neutral-400">식량 1 소모 · 유대감 상승</p>
        )}
      </div>
      {rejection && (
        <p role="alert" className="text-red-400">
          {rejection}
        </p>
      )}
    </div>
  );
}
