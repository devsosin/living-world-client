import type { TargetMarker, Trail } from './mapView';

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
          strokeWidth={trail.kind === 'active' ? 1 : 0.9}
          strokeDasharray={trail.kind === 'preview' ? '1.6 1.2' : undefined}
          className={trail.kind === 'active' ? 'stroke-sky-300' : 'stroke-amber-300'}
        />
      )}
      {trail?.kind === 'active' && end && (
        <circle data-testid="destination" cx={end.x} cy={end.y} r={1.4} className="fill-sky-300" />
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
      {status === 'blocked' ? (
        <path d="M-2,-2 L2,2 M2,-2 L-2,2" strokeWidth={0.9} className="stroke-rose-400" />
      ) : (
        <>
          <circle r={2} fill="none" strokeWidth={0.7} className="stroke-amber-300" />
          {status === 'ready' && <circle r={0.8} className="fill-amber-300" />}
        </>
      )}
    </g>
  );
}
