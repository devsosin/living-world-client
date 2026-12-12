import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { findLocation, placePlayer } from '@/domain/mapPosition';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { LocationId } from '@/domain/types';
import { SNAPSHOT_KEY, useSnapshot } from '@/ui/hooks/useSnapshot';
import { MapLegend } from './MapLegend';
import { MapSvg } from './MapSvg';
import { MovePanel } from './MovePanel';
import { NodeInfo } from './NodeInfo';
import { buildMapView } from './mapView';
import { useGameSeconds } from './useGameSeconds';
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
    <section aria-label="지도" className={`flex min-h-0 flex-col gap-1 p-2 ${className ?? ''}`}>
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
  const { map, character, movement } = snapshot;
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
    const place = placePlayer(map, character.position, gameSeconds, movement);
    const name = (id: LocationId) => findLocation(map, id)?.name ?? id;
    return buildMapView(map, place, selected, name, { target: marker, preview: path });
  }, [map, character.position, gameSeconds, movement, selected, marker, path]);

  return (
    <>
      <div className="min-h-0 flex-1">
        <MapSvg
          view={view}
          onSelectNode={(id) => {
            setSelected(id);
            const loc = findLocation(map, id);
            if (loc && flow.enabled) flow.select(loc.point);
          }}
          onPickPoint={(point) => {
            setSelected(null);
            if (flow.enabled) flow.select(point);
          }}
        />
      </div>
      <MovePanel flow={flow} />
      <NodeInfo map={map} selected={selected} />
      <MapLegend terrain={map.terrain !== undefined} />
    </>
  );
}
