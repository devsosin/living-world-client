import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState, type ReactNode } from 'react';
import { findLocation, placePlayer } from '@/domain/mapPosition';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { LocationId } from '@/domain/types';
import { SNAPSHOT_KEY, useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { LayerToggles } from './LayerToggles';
import { MapLegend } from './MapLegend';
import { MapSvg } from './MapSvg';
import { MoveHint, MovePopup } from './MovePanel';
import { NodeInfo } from './NodeInfo';
import { buildMapView } from './mapView';
import { CancelMoveButton } from '@/ui/common/CancelMoveButton';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useGameSeconds } from '@/ui/hooks/useGameSeconds';
import { useMoveFlow } from './useMoveFlow';

interface Props {
  className?: string;
  /** 주변 panel, composed by the layout (features do not import each other); listed under the map. */
  nearby?: ReactNode;
}

/**
 * Map panel: the confirmed world plus the move flow (tap a point or node → the server's path and
 * time → confirm). Nothing moves on screen until the server confirms; the marker then follows
 * the server's path by elapsed game time.
 */
export function WorldMap({ className, nearby }: Props) {
  const { data: snapshot, dataUpdatedAt, isPending, isError } = useSnapshot();
  return (
    <section
      aria-label="지도"
      className={`flex min-h-0 flex-col gap-1 overflow-y-auto p-2 ${className ?? ''}`}
    >
      {isPending && <p className="m-auto text-neutral-400">지도를 불러오는 중…</p>}
      {isError && (
        <p role="alert" className="m-auto text-rose-300">
          지도를 불러오지 못했습니다.
        </p>
      )}
      {snapshot && <LoadedMap snapshot={snapshot} receivedAtMs={dataUpdatedAt} nearby={nearby} />}
    </section>
  );
}

function LoadedMap({
  snapshot,
  receivedAtMs,
  nearby,
}: {
  snapshot: WorldSnapshot;
  receivedAtMs: number;
  nearby?: ReactNode;
}) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<LocationId | null>(null);
  const flow = useMoveFlow(snapshot);
  const cancel = useGuardedSubmit();
  const layers = useUiStore((s) => s.mapLayers);
  const setTab = useUiStore((s) => s.setMobileTab);
  const setNewsOpen = useUiStore((s) => s.setNewsOpen);
  const focusIncident = useUiStore((s) => s.focusIncident);
  const { map, character, movement, world } = snapshot;
  const gameSeconds = useGameSeconds(
    snapshot.clock,
    receivedAtMs,
    character.position.type === 'on_route' || movement !== null,
  );

  // Interpolation ends at the destination but never settles there: ask the server for the
  // confirmed state once the move should be over (the arrival event will do this once wired).
  const arrivesAt = movement?.arrives_at_seconds;
  const overdue = arrivesAt !== undefined && gameSeconds >= arrivesAt;
  useEffect(() => {
    if (overdue) void queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY });
  }, [overdue, queryClient]);

  const { marker, path } = flow;
  const view = useMemo(() => {
    const place = placePlayer(
      map,
      character.position,
      gameSeconds,
      movement,
      snapshot.clock.game_time_seconds,
    );
    const name = (id: LocationId) => findLocation(map, id)?.name ?? id;
    return buildMapView(
      map,
      place,
      selected,
      name,
      { target: marker, preview: path },
      { world, territory: layers.territory, incidents: layers.incidents },
    );
  }, [
    map,
    character.position,
    gameSeconds,
    movement,
    snapshot.clock.game_time_seconds,
    selected,
    marker,
    path,
    world,
    layers,
  ]);

  // Pins only point at the news card: the phone shows it in the play tab, desktop beside the map.
  const showIncident = (id: string) => {
    focusIncident(id);
    setNewsOpen(true);
    setTab('play');
  };

  return (
    <>
      <div className="relative min-h-[18rem] flex-1">
        <MapSvg
          view={view}
          hint={snapshot.exploration?.hint}
          controls={
            <div className="flex flex-wrap items-start gap-1">
              <LayerToggles hasWorld={world !== undefined} />
              <MapLegend
                terrain={map.terrain !== undefined}
                factions={view.factions}
                hasContested={view.hasContested}
              />
            </div>
          }
          actions={
            snapshot.available_actions.includes('cancel_move') && (
              <CancelMoveButton
                disabled={cancel.pending || flow.sending}
                onCancel={() => cancel.submit({ action_id: 'cancel_move' })}
              />
            )
          }
          popupAnchor={flow.enabled ? flow.target : null}
          popup={(placement) => (
            <MovePopup flow={flow} placement={placement}>
              {selected && <NodeInfo map={map} selected={selected} />}
            </MovePopup>
          )}
          onSelectNode={(id) => {
            setSelected(id);
            if (flow.enabled) flow.selectNode(id);
          }}
          onPickPoint={(point) => {
            setSelected(null);
            if (flow.enabled) flow.select(point);
          }}
          onSelectIncident={showIncident}
        />
      </div>
      {cancel.rejection && (
        <p role="alert" className="text-xs text-rose-300">
          {cancel.rejection}
        </p>
      )}
      <MoveHint flow={flow} />
      {nearby}
    </>
  );
}
