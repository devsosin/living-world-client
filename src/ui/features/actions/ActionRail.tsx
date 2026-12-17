import { useEffect } from 'react';
import {
  SPECIAL_KIND_ICON,
  specialActions,
  specialKind,
  unseenSpecialIds,
  type SpecialAction,
} from '@/domain/specialActions';
import { useGameSeconds } from '@/ui/hooks/useGameSeconds';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';

/**
 * Floating action panel (bottom-right of the log). It lists only the `special_actions` the server marked
 * (new discoveries, hidden things, AI interactions); routine actions live on their own screens. With none it
 * renders nothing. A ● badge on the closed button tells there is something new. Submitting sends the item's
 * `action_id` and `target_id` to `POST /actions`; the item leaves when the next snapshot no longer lists it.
 */
export function ActionRail({ className }: { className?: string }) {
  const { data, dataUpdatedAt } = useSnapshot();
  const open = useUiStore((s) => s.railOpen);
  const setOpen = useUiStore((s) => s.setRailOpen);
  const seen = useUiStore((s) => s.seenSpecialIds);
  const markSeen = useUiStore((s) => s.markSpecialSeen);
  const { submit, pending, rejection } = useGuardedSubmit();

  const listed = (data?.special_actions ?? []).filter((a) => a.kind !== 'training');
  const expiring = listed.some((a) => a.expires_at_seconds !== undefined);
  const now = useGameSeconds(
    data?.clock ?? { game_time_seconds: 0, time_scale: 1, server_time_ms: 0 },
    dataUpdatedAt,
    expiring,
  );
  const items = data ? specialActions(data, expiring ? now : undefined) : [];
  const unseen = unseenSpecialIds(items, seen);
  const ids = items.map((a) => a.id).join('|');

  // Opened while items are shown: they count as seen. Ids that left the list are dropped from the memory.
  useEffect(() => {
    if (open && ids !== '') markSeen(ids.split('|'));
  }, [open, ids, markSeen]);

  if (!data || items.length === 0) return null;

  return (
    <section
      aria-label="행동"
      className={`flex max-w-[min(20rem,calc(100vw-1rem))] flex-col items-end gap-2 ${className ?? ''}`}
    >
      {open && (
        <div
          id="action-rail-body"
          className="flex max-h-[50vh] w-full flex-col gap-2 overflow-y-auto rounded-lg border border-neutral-600 bg-neutral-900/95 p-2 shadow-lg"
        >
          <ul className="flex flex-col gap-2">
            {items.map((a) => (
              <SpecialItem
                key={a.id}
                action={a}
                disabled={pending}
                onSubmit={() =>
                  submit({
                    action_id: a.action_id,
                    ...(a.target_id !== undefined ? { target_id: a.target_id } : {}),
                  })
                }
              />
            ))}
          </ul>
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
      <button
        type="button"
        aria-expanded={open}
        aria-controls="action-rail-body"
        aria-label={
          open ? '행동 접기' : unseen.length > 0 ? '행동 펼치기, 새 항목 있음' : '행동 펼치기'
        }
        onClick={() => setOpen(!open)}
        className="relative min-h-11 rounded-full border border-amber-300/70 bg-neutral-900/95 px-4 text-sm font-semibold shadow-lg hover:bg-neutral-800"
      >
        행동 {open ? '▾' : '▴'}
        {!open && unseen.length > 0 && (
          <span
            data-testid="rail-badge"
            aria-hidden
            className="absolute -top-1 -right-1 text-base leading-none text-amber-300"
          >
            ●
          </span>
        )}
      </button>
    </section>
  );
}

function SpecialItem({
  action,
  disabled,
  onSubmit,
}: {
  action: SpecialAction;
  disabled: boolean;
  onSubmit: () => void;
}) {
  const kind = specialKind(action.kind);
  return (
    <li>
      <button
        type="button"
        disabled={disabled}
        data-kind={kind}
        onClick={onSubmit}
        className="flex min-h-11 w-full items-center gap-2 rounded border border-neutral-500 bg-neutral-800 px-3 py-1 text-left text-sm hover:bg-neutral-700 disabled:opacity-50"
      >
        <span aria-hidden className="shrink-0 text-amber-300">
          {SPECIAL_KIND_ICON[kind]}
        </span>
        <span className="flex min-w-0 flex-1 flex-col">
          <span>{action.label}</span>
          {action.hint && <span className="text-xs text-neutral-400">{action.hint}</span>}
        </span>
      </button>
    </li>
  );
}
