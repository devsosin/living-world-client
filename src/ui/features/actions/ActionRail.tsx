import { useState } from 'react';
import { actionLabel, needsTarget } from '@/domain/actionView';
import type { ActionDraft, ActionId } from '@/domain/actions';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { MovePicker } from './MovePicker';
import { ReleasePicker, TacticPicker } from './pickers';
import { useRailSubmit } from './useRailSubmit';

/** `enlist_unit` targets the encountered unit; the rest of these take no target. */
function plainDraft(id: ActionId, encounterId: number | undefined): ActionDraft {
  return id === 'enlist_unit' && encounterId !== undefined
    ? { action_id: id, target_id: String(encounterId) }
    : { action_id: id };
}

const buttonClass =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-4 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * Floating, collapsible rail of the actions the server currently offers. Nothing is added
 * client-side. Hidden while the server offers none (e.g. in a battle, client#9).
 */
export function ActionRail({ className }: { className?: string }) {
  const { data } = useSnapshot();
  const open = useUiStore((s) => s.railOpen);
  const setOpen = useUiStore((s) => s.setRailOpen);
  const { submit, pending, rejection } = useRailSubmit();
  const [picking, setPicking] = useState<ActionId | null>(null);

  if (!data || data.available_actions.length === 0) return null;
  const actions = data.available_actions;
  const active = picking && actions.includes(picking) ? picking : null;
  const close = () => setPicking(null);
  const send = (id: ActionId) => (targetId: string) =>
    submit({ action_id: id, target_id: targetId }, close);
  const pickerProps = { snapshot: data, disabled: pending, onClose: close };

  return (
    <section
      aria-label="행동"
      className={`rounded-lg border border-neutral-600 bg-neutral-900/95 p-2 shadow-lg ${className ?? ''}`}
    >
      <button
        type="button"
        aria-expanded={open}
        aria-controls="action-rail-body"
        onClick={() => setOpen(!open)}
        className="min-h-11 w-full rounded px-3 text-sm font-semibold hover:bg-neutral-800"
      >
        행동 {open ? '접기 ▴' : '펼치기 ▾'}
      </button>
      {open && (
        <div id="action-rail-body" className="mt-2 flex flex-col gap-2">
          <div className="flex flex-wrap justify-center gap-2">
            {actions.map((id) => (
              <button
                key={id}
                type="button"
                disabled={pending}
                aria-pressed={needsTarget(id) ? active === id : undefined}
                onClick={() => {
                  if (needsTarget(id)) setPicking(active === id ? null : id);
                  else submit(plainDraft(id, data.encounter?.id));
                }}
                className={buttonClass}
              >
                {actionLabel(id)}
              </button>
            ))}
          </div>
          {active === 'move_to_location' && (
            <MovePicker {...pickerProps} onPick={send('move_to_location')} />
          )}
          {active === 'release_unit' && (
            <ReleasePicker {...pickerProps} onPick={send('release_unit')} />
          )}
          {active === 'set_tactic' && <TacticPicker {...pickerProps} onPick={send('set_tactic')} />}
          {pending && (
            <p role="status" className="text-center text-sm text-neutral-400">
              서버 확인을 기다리는 중…
            </p>
          )}
          {rejection && (
            <p role="alert" className="text-center text-sm text-red-400">
              {rejection}
            </p>
          )}
        </div>
      )}
    </section>
  );
}
