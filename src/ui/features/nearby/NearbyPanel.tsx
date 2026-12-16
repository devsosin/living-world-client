import { useState } from 'react';
import { hintCopy, unseenSignIds } from '@/domain/explorationView';
import { canApproach, groupNearby, nearbySummary } from '@/domain/nearbyView';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { NearbyItem } from './NearbyItem';
import { NearbySheet } from './NearbySheet';

/**
 * "주변": what is around the character, as text, apart from the map (the map never draws it).
 * 가까움 is listed; 먼 곳 and 흔적 are folded with a count. Hidden until the server sends a
 * `nearby` block at all (older servers); an empty list says so. `접근하기` is offered only when the
 * server lists `approach_nearby`; the answer (move started, or `TARGET_NOT_FOUND`) is the server's.
 */
export function NearbyPanel({ className }: { className?: string }) {
  const { data } = useSnapshot();
  const open = useUiStore((s) => s.nearbyOpen);
  const setOpen = useUiStore((s) => s.setNearbyOpen);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [folded, setFolded] = useState<{ far: boolean; sign: boolean }>({
    far: false,
    sign: false,
  });
  // Traces already listed when the panel first got data are not news (a reload must not flag them).
  const [baseline, setBaseline] = useState<readonly string[] | null>(null);
  const seenSigns = useUiStore((s) => s.seenSignIds);
  const markSeen = useUiStore((s) => s.markSignsSeen);
  const { submit, pending, rejection } = useGuardedSubmit();

  const nearby = data?.nearby;
  if (!data || !nearby) return null;
  const groups = groupNearby(nearby);
  const selected = nearby.entries.find((e) => e.id === selectedId) ?? null;
  const summary = nearbySummary(nearby);
  const signIds = nearby.entries.filter((e) => e.tier === 'sign').map((e) => e.id);
  if (baseline === null) setBaseline(signIds);
  const fresh = unseenSignIds(nearby, [...seenSigns, ...(baseline ?? signIds)]);
  const hint = data.exploration?.hint;
  // Seeing a trace (unfolding the group or opening it) clears its mark; ids that left the list are forgotten.
  const seeSigns = () => markSeen(groups.sign.map((e) => e.id));
  const toggle = (key: 'far' | 'sign') => {
    if (key === 'sign' && fresh.length > 0) {
      // Shown open because of the new trace: the first tap acknowledges it and keeps the list open.
      seeSigns();
      setFolded((f) => ({ ...f, sign: true }));
      return;
    }
    setFolded((f) => ({ ...f, [key]: !f[key] }));
  };

  return (
    <section
      aria-label="주변"
      className={`flex flex-col border-b border-neutral-700 ${className ?? ''}`}
    >
      <h2 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="nearby-body"
          onClick={() => setOpen(!open)}
          className="flex min-h-11 w-full items-center justify-between px-3 text-left text-sm font-semibold hover:bg-neutral-800"
        >
          <span>
            {summary}
            {fresh.length > 0 && (
              <span data-testid="nearby-dot" className="ml-1.5 text-amber-300">
                <span aria-hidden>●</span>
                <span className="sr-only"> 새 흔적</span>
              </span>
            )}
          </span>
          <span aria-hidden>{open ? '▾' : '▴'}</span>
        </button>
      </h2>
      {open && (
        <div id="nearby-body" className="flex flex-col gap-1 px-1 pb-2">
          {hint && (
            <p
              data-testid="exploration-hint"
              className="flex items-center gap-2 px-2 py-1 text-sm text-amber-200"
            >
              <span aria-hidden>{hint.step >= 2 ? '┅▸' : '…'}</span>
              <span>{hintCopy(hint)}</span>
            </p>
          )}
          {nearby.entries.length === 0 && (
            <p className="px-2 py-2 text-sm text-neutral-400">근처에 눈에 띄는 것이 없다</p>
          )}
          {groups.near.length > 0 && (
            <>
              <h3 className="px-2 pt-1 text-xs text-neutral-400">가까움</h3>
              <ul className="flex flex-col">
                {groups.near.map((e) => (
                  <NearbyItem key={e.id} entry={e} onOpen={() => setSelectedId(e.id)} />
                ))}
              </ul>
            </>
          )}
          {(
            [
              ['far', '먼 곳', groups.far],
              ['sign', '흔적', groups.sign],
            ] as const
          ).map(([key, label, list]) =>
            list.length === 0 ? null : (
              <div key={key} className="flex flex-col">
                <button
                  type="button"
                  aria-expanded={folded[key] || (key === 'sign' && fresh.length > 0)}
                  onClick={() => toggle(key)}
                  className="flex min-h-11 items-center justify-between rounded px-2 text-left text-sm text-neutral-300 hover:bg-neutral-800"
                >
                  <span>
                    {label} <span className="text-neutral-400">{list.length}</span>
                  </span>
                  <span aria-hidden>{folded[key] ? '▾' : '▸'}</span>
                </button>
                {(folded[key] || (key === 'sign' && fresh.length > 0)) && (
                  <ul className="flex flex-col">
                    {list.map((e) => (
                      <NearbyItem
                        key={e.id}
                        entry={e}
                        fresh={key === 'sign' && fresh.includes(e.id)}
                        onOpen={() => {
                          if (key === 'sign') seeSigns();
                          setSelectedId(e.id);
                        }}
                      />
                    ))}
                  </ul>
                )}
              </div>
            ),
          )}
          {rejection && (
            <p role="alert" className="px-2 text-sm text-red-400">
              {rejection}
            </p>
          )}
        </div>
      )}
      {selected && (
        <NearbySheet
          entry={selected}
          canApproach={canApproach(data.available_actions)}
          pending={pending}
          onClose={() => setSelectedId(null)}
          onApproach={(mode) =>
            submit(
              {
                action_id: 'approach_nearby',
                target_id: selected.id,
                ...(mode === 'run' ? { mode } : {}),
              },
              () => setSelectedId(null),
            )
          }
        />
      )}
    </section>
  );
}
