import type { TargetMarker, Trail } from './mapView';
import { Fixed } from './Fixed';

const toPoints = (pts: { x: number; y: number }[]) => pts.map((p) => `${p.x},${p.y}`).join(' ');

/** The server's polyline (preview dashed, active solid) and the destination mark. */
export function PathLayer({ trail, target }: { trail: Trail | null; target: TargetMarker | null }) {
  const end = trail?.points[trail.points.length - 1];
  return (
    <g pointerEvents="none">
      {trail && (
        <polyline
          data-testid={`trail-${trail.kind}`}
          points={toPoints(trail.points)}
          fill="none"
          strokeLinejoin="round"
          strokeLinecap="round"
          vectorEffect="non-scaling-stroke"
          strokeWidth={3}
          strokeDasharray={trail.kind === 'preview' ? '6 5' : undefined}
          className={trail.kind === 'active' ? 'stroke-sky-300' : 'stroke-amber-300'}
        />
      )}
      {trail?.kind === 'active' && end && (
        <g transform={`translate(${end.x} ${end.y})`}>
          <Fixed>
            <circle data-testid="destination" r={1.4} className="fill-sky-300" />
          </Fixed>
        </g>
      )}
      {target && <TargetGlyph target={target} />}
    </g>
  );
}

/** Shape tells the state: ✕ refused, ring while asking, ring with dot once the server gave a path. */
function TargetGlyph({ target }: { target: TargetMarker }) {
  const { point, status } = target;
  return (
    <g data-testid="target" data-status={status} transform={`translate(${point.x} ${point.y})`}>
      <Fixed>
        {status === 'blocked' ? (
          <path d="M-2,-2 L2,2 M2,-2 L-2,2" strokeWidth={0.9} className="stroke-rose-400" />
        ) : (
          <>
            <circle r={2} fill="none" strokeWidth={0.7} className="stroke-amber-300" />
            {status === 'ready' && <circle r={0.8} className="fill-amber-300" />}
          </>
        )}
      </Fixed>
    </g>
  );
}
