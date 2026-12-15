import { useState } from 'react';
import { actionLabel } from '@/domain/actionView';
import type { ActionId } from '@/domain/actions';
import type { Unit } from '@/domain/army';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';

const buttonClass =
  'min-h-11 rounded border border-neutral-500 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * Release (방생) and feed (급식) of one army unit. A button shows only while the server offers its
 * action (`snapshot.available_actions`); feeding is for captured monsters only. Nothing changes on
 * screen until the next snapshot confirms it.
 */
export function UnitActions({ unit, offered }: { unit: Unit; offered: readonly ActionId[] }) {
  const canFeed = offered.includes('feed_unit') && unit.kind.type === 'captured_monster';
  const canRelease = offered.includes('release_unit');
  if (!canFeed && !canRelease) return null;
  return <UnitButtons unit={unit} canFeed={canFeed} canRelease={canRelease} />;
}

function UnitButtons({
  unit,
  canFeed,
  canRelease,
}: {
  unit: Unit;
  canFeed: boolean;
  canRelease: boolean;
}) {
  const { submit, pending, rejection } = useGuardedSubmit();
  const [confirming, setConfirming] = useState(false);
  const target_id = String(unit.id);
  return (
    <div className="flex flex-col gap-1">
      <div className="flex flex-wrap items-center gap-2">
        {canFeed && (
          <button
            type="button"
            disabled={pending}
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
      </div>
      {rejection && (
        <p role="alert" className="text-red-400">
          {rejection}
        </p>
      )}
    </div>
  );
}
