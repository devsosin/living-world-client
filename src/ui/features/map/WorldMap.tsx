import { useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';
import { findLocation, placePlayer } from '@/domain/mapPosition';
import type { LocationId } from '@/domain/types';
import { SNAPSHOT_KEY, useSnapshot } from '@/ui/hooks/useSnapshot';
import { MapLegend } from './MapLegend';
import { MapSvg } from './MapSvg';
import { NodeInfo } from './NodeInfo';
import { buildMapView } from './mapView';
import { useGameSeconds } from './useGameSeconds';

interface Props {
  className?: string;
}

/** Read-only map panel: the snapshot's static map plus the player's confirmed position. */
export function WorldMap({ className }: Props) {
  const { data: snapshot, dataUpdatedAt, isPending, isError } = useSnapshot();
  const queryClient = useQueryClient();
  const [selected, setSelected] = useState<LocationId | null>(null);
  const position = snapshot?.character.position;
  const gameSeconds = useGameSeconds(
    snapshot?.clock ?? { game_time_seconds: 0, time_scale: 1, server_time_ms: 0 },
    dataUpdatedAt,
    position?.type === 'on_route',
  );

  // Interpolation ends at the destination but never settles there: ask the server for the
  // confirmed state once the move should be over (the arrival event will do this once wired).
  const arrivesAt = snapshot?.movement?.arrives_at_seconds;
  const overdue = arrivesAt !== undefined && gameSeconds >= arrivesAt;
  useEffect(() => {
    if (overdue) void queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY });
  }, [overdue, queryClient]);

  const view = useMemo(() => {
    if (!snapshot) return null;
    const { map, character } = snapshot;
    const place = placePlayer(map, character.position, gameSeconds);
    const name = (id: LocationId) => findLocation(map, id)?.name ?? id;
    return buildMapView(map, place, selected, name);
  }, [snapshot, gameSeconds, selected]);

  return (
    <section aria-label="지도" className={`flex min-h-0 flex-col gap-1 p-2 ${className ?? ''}`}>
      {isPending && <p className="m-auto text-neutral-400">지도를 불러오는 중…</p>}
      {isError && (
        <p role="alert" className="m-auto text-rose-300">
          지도를 불러오지 못했습니다.
        </p>
      )}
      {snapshot && view && (
        <>
          <div className="min-h-0 flex-1">
            <MapSvg view={view} onSelectNode={setSelected} />
          </div>
          <NodeInfo map={snapshot.map} selected={selected} />
          <MapLegend />
        </>
      )}
    </section>
  );
}
