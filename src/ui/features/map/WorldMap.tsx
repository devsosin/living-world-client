import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { findLocation, placePlayer } from '@/domain/mapPosition';
import { partyPins } from '@/domain/partyView';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { LocationId } from '@/domain/types';
import { SNAPSHOT_KEY, useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { MoveModeToggle } from '@/ui/common/MoveModeToggle';
import { LayerToggles } from './LayerToggles';
import { MapLegend } from './MapLegend';
import { MapSvg } from './MapSvg';
import { MoveHint, MoveOptions, MovePopup } from './MovePanel';
import { WarCard } from './WarCard';
import { NodeInfo } from './NodeInfo';
import { buildMapView } from './mapView';
import { useGameSeconds } from '@/ui/hooks/useGameSeconds';
import { useMoveFlow } from './useMoveFlow';

interface Props {
  className?: string;
}

/**
 * Map panel: the confirmed world plus the move flow (tap a point or node → the server's path and
 * time → confirm). Nothing moves on screen until the server confirms; the marker then follows
 * the server's path by elapsed game time.
 */
export function WorldMap({ className }: Props) {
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
      {snapshot && <LoadedMap snapshot={snapshot} receivedAtMs={dataUpdatedAt} />}
    </section>
  );
}

function LoadedMap({ snapshot, receivedAtMs }: { snapshot: WorldSnapshot; receivedAtMs: number }) {
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<LocationId | null>(null);
  const flow = useMoveFlow(snapshot);
  const layers = useUiStore((s) => s.mapLayers);
  const setTab = useUiStore((s) => s.setMobileTab);
  const setNewsOpen = useUiStore((s) => s.setNewsOpen);
  const focusIncident = useUiStore((s) => s.focusIncident);
  const focusedWar = useUiStore((s) => s.focusedWar);
  const focusWar = useUiStore((s) => s.focusWar);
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
  const pins = useMemo(() => partyPins(snapshot), [snapshot]);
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
      {
        world,
        territory: layers.territory,
        incidents: layers.incidents,
        warFront: layers.warFront,
        party: pins,
      },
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
    pins,
  ]);

  // Pins only point at the news card: the phone shows it in the play tab, desktop beside the map.
  const showIncident = (id: string) => {
    focusIncident(id);
    setNewsOpen(true);
    setTab('play');
  };

  const warCard = view.fronts.find((f) => f.eventId === focusedWar) ?? null;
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
            movement ? (
              <MoveModeToggle snapshot={snapshot} className="max-w-[15rem] p-1" />
            ) : undefined
          }
          popupAnchor={flow.enabled ? flow.target : null}
          popup={(placement) => <MovePopup flow={flow} placement={placement} />}
          onSelectNode={(id) => {
            setSelected(id);
            if (flow.enabled) flow.selectNode(id);
          }}
          onPickPoint={(point) => {
            setSelected(null);
            if (flow.enabled) flow.select(point);
          }}
          onSelectIncident={showIncident}
          selectedWar={view.fronts.some((f) => f.eventId === focusedWar) ? focusedWar : null}
          onSelectWar={(id) => focusWar(id === focusedWar ? null : id)}
        />
      </div>
      {warCard && (
        <WarCard
          front={warCard}
          nowSeconds={gameSeconds}
          canMove={flow.enabled}
          onMove={() => flow.select(warCard.point)}
          onNews={() => showIncident(warCard.eventId)}
          onClose={() => focusWar(null)}
        />
      )}
      <MoveOptions flow={flow} />
      {selected && <NodeInfo map={map} selected={selected} />}
      <MoveHint flow={flow} />
    </>
  );
}
