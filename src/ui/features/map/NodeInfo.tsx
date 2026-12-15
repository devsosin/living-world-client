import type { GameMap } from '@/domain/map';
import { findLocation, otherEnd, routesAt } from '@/domain/mapPosition';
import { routeTravel } from '@/domain/routeTravel';
import { formatTravelSeconds } from '@/domain/duration';
import type { LocationId } from '@/domain/types';

/** Info for the selected node (shown in the move popup): its danger and each route out with time and danger. Info only. */
export function NodeInfo({ map, selected }: { map: GameMap; selected: LocationId | null }) {
  const loc = selected ? findLocation(map, selected) : null;
  if (!loc) return null;
  const routes = routesAt(map, loc.id);
  return (
    <div aria-live="polite" className="text-xs text-neutral-200">
      <p className="font-medium">
        {loc.name} · 위험도 {loc.danger}
      </p>
      <ul className="text-neutral-300">
        {routes.map((r) => (
          <li key={r.id}>
            {loc.name} → {findLocation(map, otherEnd(r, loc.id))?.name ?? '?'} ·{' '}
            {formatTravelSeconds(routeTravel(map, r)?.seconds ?? 0)} · 위험도 {r.danger}
            {r.blocked ? ' · 통행 불가' : ''}
          </li>
        ))}
      </ul>
    </div>
  );
}
