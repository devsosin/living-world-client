import { useState } from 'react';
import { moveModeToggle } from '@/domain/moveMode';
import { actionLabel, needsTarget, railActions, railShortcuts } from '@/domain/actionView';
import type { ActionId } from '@/domain/actions';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { ContinueAfterBattleToggle } from '@/ui/common/ContinueAfterBattleToggle';
import { MovePicker } from './MovePicker';
import { ReleasePicker } from './pickers';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';

const buttonClass =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * Compact floating button group (bottom-right of the log), collapsible of the actions the server currently offers. Nothing is added
 * client-side. Hidden while the server offers none (e.g. in a battle, client#9).
 */
export function ActionRail({ className }: { className?: string }) {
  const { data } = useSnapshot();
  const open = useUiStore((s) => s.railOpen);
  const setOpen = useUiStore((s) => s.setRailOpen);
  const { submit, pending, rejection } = useGuardedSubmit();
  const [picking, setPicking] = useState<ActionId | null>(null);

  const continueAfterBattle = useUiStore((s) => s.continueAfterBattle);
  const setTab = useUiStore((s) => s.setMobileTab);
  const setPlayTab = useUiStore((s) => s.setPlayTab);
  const setShopOpen = useUiStore((s) => s.setShopOpen);
  const actions = data ? railActions(data) : [];
  const toggle = data ? moveModeToggle(data) : null;
  // Shop sheet: only where the snapshot carries a shop and the server offers buying.
  const atShop = !!data?.shop && data.available_actions.includes('buy_item');
  // Only when nothing else is offered (e.g. on a bare point): otherwise the tabs are one tap away.
  const shortcuts = data && actions.length === 0 ? railShortcuts(data) : [];
  if (!data || (actions.length === 0 && shortcuts.length === 0 && !atShop)) return null;
  const active = picking && actions.includes(picking) ? picking : null;
  const close = () => setPicking(null);
  const send = (id: ActionId) => (targetId: string) =>
    submit(
      {
        action_id: id,
        target_id: targetId,
        ...(id === 'move_to_location' && !continueAfterBattle
          ? { continue_after_battle: false }
          : {}),
      },
      close,
    );
  const pickerProps = { snapshot: data, disabled: pending, onClose: close };

  return (
    <section
      aria-label="행동"
      className={`flex max-w-[min(20rem,calc(100vw-1rem))] flex-col items-end gap-2 ${className ?? ''}`}
    >
      {open && (
        <div
          id="action-rail-body"
          className="flex max-h-[50vh] flex-col gap-2 overflow-y-auto rounded-lg border border-neutral-600 bg-neutral-900/95 p-2 shadow-lg"
        >
          <div className="flex flex-wrap justify-center gap-2">
            {actions.map((id) => (
              <button
                key={id}
                type="button"
                disabled={pending}
                aria-pressed={needsTarget(id) ? active === id : undefined}
                onClick={() => {
                  if (needsTarget(id)) setPicking(active === id ? null : id);
                  else if (id === 'set_move_mode' && toggle)
                    submit({ action_id: id, mode: toggle.next });
                  else submit({ action_id: id });
                }}
                className={buttonClass}
              >
                {id === 'set_move_mode' && toggle ? toggle.label : actionLabel(id)}
              </button>
            ))}
            {shortcuts.map((s) => (
              <button
                key={s.id}
                type="button"
                onClick={() => {
                  setTab(s.tab);
                  if (s.tab === 'army') setPlayTab('army');
                  setOpen(false);
                }}
                className={buttonClass}
              >
                {s.label}
              </button>
            ))}
          </div>
          {active === 'move_to_location' && (
            <>
              <ContinueAfterBattleToggle disabled={pending} />
              <MovePicker {...pickerProps} onPick={send('move_to_location')} />
            </>
          )}
          {active === 'release_unit' && (
            <ReleasePicker {...pickerProps} onPick={send('release_unit')} />
          )}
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
      {/* Outside the collapsed panel: on arrival at a settlement the shop must be one tap away. */}
      {atShop && (
        <button
          type="button"
          onClick={() => {
            setShopOpen(true);
            setOpen(false);
          }}
          className={`${buttonClass} min-h-11 border-amber-300/70 bg-neutral-900/95 font-semibold shadow-lg`}
        >
          상점
        </button>
      )}
      <button
        type="button"
        aria-expanded={open}
        aria-controls="action-rail-body"
        aria-label={open ? '행동 접기' : '행동 펼치기'}
        onClick={() => setOpen(!open)}
        className="min-h-11 rounded-full border border-amber-300/70 bg-neutral-900/95 px-4 text-sm font-semibold shadow-lg hover:bg-neutral-800"
      >
        행동 {open ? '▾' : '▴'}
      </button>
    </section>
  );
}
