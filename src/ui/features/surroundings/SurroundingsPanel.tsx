import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { hintCopy } from '@/domain/explorationView';
import { canApproach, groupByBearing, nearbySummary } from '@/domain/nearbyView';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { sceneOfSnapshot, useSurroundingsAlerts } from '@/ui/hooks/useSurroundings';
import { useDesktop } from '@/ui/hooks/useDesktop';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { NearbyItem } from './NearbyItem';
import { NearbyPlayers } from './NearbyPlayers';
import { NearbySheet } from './NearbySheet';
import { SkirmishJoin } from './SkirmishJoin';
import { SurroundingsScene } from './SurroundingsScene';

/** How long freshly revealed traces keep their ● while the tab is open. */
const FRESH_MS = 4000;

/**
 * 주변 탭 (design/29 6): a third-person scene on top, the same entries by bearing below. Everything that used to sit
 * under the map ("주변" panel, `접근하기`) lives here. Hidden content when the server sends no `nearby` block at all
 * (older servers and mocks): the scene still shows the ground and the character, the list says nothing is around.
 * `접근하기` is offered only when the server lists `approach_nearby`; the answer is the server's.
 */
export function SurroundingsPanel({ className }: { className?: string }) {
  const { data } = useSnapshot();
  const [sheetId, setSheetId] = useState<string | null>(null);
  const pickedId = useUiStore((s) => s.pickedNearbyId);
  const setPickedId = useUiStore((s) => s.pickNearby);
  const { submit, pending, rejection } = useGuardedSubmit();
  const alerts = useSurroundingsAlerts();
  const desktop = useDesktop();
  const visible = useUiStore((s) =>
    desktop ? s.refTab === 'surroundings' : s.mobileTab === 'surroundings',
  );
  const listRef = useRef<HTMLDivElement>(null);
  const markAllSeen = useEffectEvent(alerts.markAllSeen);
  const hasFresh = alerts.freshSigns.length > 0 || alerts.freshHint;
  // Seen once the tab has been open for a moment; closing it keeps the mark gone.
  useEffect(() => {
    if (!visible || !hasFresh) return;
    const t = setTimeout(() => markAllSeen(), FRESH_MS);
    return () => clearTimeout(t);
  }, [visible, hasFresh]);
  useEffect(() => {
    if (pickedId)
      listRef.current
        ?.querySelector(`[data-entry="${pickedId}"]`)
        ?.scrollIntoView?.({ block: 'nearest' });
  }, [pickedId]);

  if (!data) return null;
  const nearby = data.nearby;
  const entries = nearby?.entries ?? [];
  const groups = groupByBearing(nearby);
  const selected = entries.find((e) => e.id === sheetId) ?? null;
  const scene = sceneOfSnapshot(data);
  const hint = data.exploration?.hint;
  return (
    <section aria-label="주변" className={`flex min-h-0 flex-col ${className ?? ''}`}>
      <SurroundingsScene
        sceneId={scene.sceneId}
        time={scene.time}
        moving={scene.moving}
        entries={entries}
        hint={hint}
        pickedId={pickedId}
        onPick={setPickedId}
      />
      <div
        ref={listRef}
        role="group"
        aria-label="방위별 목록"
        className="min-h-0 flex-1 overflow-y-auto pb-[env(safe-area-inset-bottom)]"
      >
        <h2 className="m-0 flex items-center px-3 py-2 text-sm font-semibold">
          {nearbySummary(nearby)}
          {hasFresh && (
            <span data-testid="nearby-dot" className="ml-1.5 text-amber-300">
              <span aria-hidden>●</span>
              <span className="sr-only"> 새 소식</span>
            </span>
          )}
        </h2>
        <SkirmishJoin />
        {hint && (
          <p
            data-testid="exploration-hint"
            className="flex items-center gap-2 px-3 py-1 text-sm text-amber-200"
          >
            <span aria-hidden>{hint.step >= 2 ? '┅▸' : '…'}</span>
            <span>{hintCopy(hint)}</span>
          </p>
        )}
        {groups.length === 0 && (
          <p className="px-3 py-2 text-sm text-neutral-400">근처에 눈에 띄는 것이 없다</p>
        )}
        {groups.map((g) => (
          <div key={g.key} className="flex flex-col px-1 pb-1">
            <h3 className="px-2 pt-1 text-xs text-neutral-400">
              {g.label} <span className="text-neutral-500">{g.entries.length}</span>
            </h3>
            <ul className="flex flex-col">
              {g.entries.map((e) => {
                const fresh = alerts.freshSigns.includes(e.id);
                return (
                  <NearbyItem
                    key={e.id}
                    entry={e}
                    fresh={fresh}
                    highlighted={pickedId === e.id}
                    onOpen={() => {
                      if (fresh) alerts.markSignSeen(e.id);
                      setPickedId(e.id);
                      setSheetId(e.id);
                    }}
                  />
                );
              })}
            </ul>
          </div>
        ))}
        <NearbyPlayers snapshot={data} />
        {rejection && (
          <p role="alert" className="px-3 text-sm text-red-400">
            {rejection}
          </p>
        )}
      </div>
      {selected && (
        <NearbySheet
          entry={selected}
          canApproach={canApproach(data.available_actions)}
          pending={pending}
          onClose={() => setSheetId(null)}
          onApproach={(mode) =>
            submit(
              {
                action_id: 'approach_nearby',
                target_id: selected.id,
                ...(mode === 'run' ? { mode } : {}),
              },
              () => setSheetId(null),
            )
          }
        />
      )}
    </section>
  );
}
