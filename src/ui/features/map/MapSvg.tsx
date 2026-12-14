import { useMemo, type KeyboardEvent } from 'react';
import type { MapPoint } from '@/domain/map';
import type { LocationId } from '@/domain/types';
import { Fixed } from './Fixed';
import { PathLayer } from './PathLayer';
import { IncidentPins } from './IncidentPins';
import { TerrainLayer } from './TerrainLayer';
import { TerritoryLayer } from './TerritoryLayer';
import { nearestMarker, screenToMap } from './screenToMap';
import { SHAPE_LABEL, type MapView, type NodeMarker, type NodeShape } from './mapView';
import { LABEL_PX, placeLabels, type PlacedLabel } from './labelLayout';
import { MAP_VIEWBOX, useMapZoom } from './useMapZoom';

interface Props {
  view: MapView;
  onSelectNode: (id: LocationId) => void;
  /** A tap/click on open ground (not on a node), in map coordinates. */
  onPickPoint: (point: MapPoint) => void;
  /** A tap on an event pin (the map only forwards the id). */
  onSelectIncident: (id: string) => void;
}

const R = 3.2;

/** Shape differs per kind (square / circle / diamond) so colour is never the only cue. */
export function NodeGlyph({ shape, className }: { shape: NodeShape; className?: string }) {
  if (shape === 'stronghold') {
    return <rect x={-R} y={-R} width={R * 2} height={R * 2} className={className} />;
  }
  if (shape === 'contested') {
    const d = R * 1.35;
    return <polygon points={`0,${-d} ${d},0 0,${d} ${-d},0`} className={className} />;
  }
  return <circle r={R} className={className} />;
}

const FILL: Record<NodeShape, string> = {
  stronghold: 'fill-sky-400',
  explore: 'fill-emerald-400',
  contested: 'fill-rose-500',
};

function Node({ node, onSelect }: { node: NodeMarker; onSelect: (id: LocationId) => void }) {
  const onKey = (e: KeyboardEvent) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      onSelect(node.id);
    }
  };
  const label = `${node.name}, ${SHAPE_LABEL[node.shape]}, 위험도 ${node.danger}${node.current ? ', 현재 위치' : ''}`;
  return (
    <g
      data-testid={`node-${node.id}`}
      transform={`translate(${node.point.x} ${node.point.y})`}
      role="button"
      tabIndex={0}
      aria-label={label}
      aria-pressed={node.selected}
      className="cursor-pointer outline-none focus-visible:[&>.focus]:stroke-white"
      onClick={(e) => {
        e.stopPropagation();
        onSelect(node.id);
      }}
      onKeyDown={onKey}
    >
      <Fixed>
        <circle r={R * 2} className="focus fill-transparent stroke-transparent" strokeWidth={0.6} />
        <NodeGlyph
          shape={node.shape}
          className={`${FILL[node.shape]} ${node.selected ? 'stroke-white' : 'stroke-neutral-900'}`}
        />
      </Fixed>
    </g>
  );
}

/** Name with a dark halo so it stays readable over terrain and route lines. */
function NodeLabel({
  label,
  node,
  selected,
}: {
  label: PlacedLabel;
  node: NodeMarker;
  selected: boolean;
}) {
  return (
    <g transform={`translate(${node.point.x} ${node.point.y})`}>
      <Fixed px>
        <text
          data-testid={`label-${label.id}`}
          x={label.dx}
          y={label.dy}
          textAnchor={label.anchor}
          fontSize={LABEL_PX}
          fontWeight={selected ? 700 : 500}
          strokeWidth={LABEL_PX * 0.3}
          strokeLinejoin="round"
          paintOrder="stroke"
          className={`stroke-neutral-950 ${selected ? 'fill-amber-200' : 'fill-neutral-100'}`}
        >
          {node.name}
        </text>
      </Fixed>
    </g>
  );
}

/**
 * SVG renderer for a `MapView`. Clicks only choose a target; the move itself is confirmed in the
 * panel below the map and nothing here is sent to the server.
 */
export function MapSvg({ view, onSelectNode, onPickPoint, onSelectIncident }: Props) {
  const fitPoints = useMemo(
    () => [...view.nodes.map((n) => n.point), ...(view.player ? [view.player.point] : [])],
    [view.nodes, view.player],
  );
  const { svgRef, layerRef, k, pxPerUnit, showFit, showAll } = useMapZoom(fitPoints);
  const labels = useMemo(
    () => placeLabels(view.nodes, view.player?.point ?? null, pxPerUnit, k),
    [view.nodes, view.player, pxPerUnit, k],
  );
  const nodeOf = useMemo(() => new Map(view.nodes.map((n) => [n.id, n])), [view.nodes]);
  const selectedId = view.nodes.find((n) => n.selected)?.id;
  const { x, y, size } = MAP_VIEWBOX;
  const zoomedIn = k > 1.2;
  return (
    <div className="relative h-full w-full">
      <svg
        ref={svgRef}
        viewBox={`${x} ${y} ${size} ${size}`}
        role="group"
        aria-label="월드 지도"
        className="h-full w-full touch-none select-none"
        onClick={(e) => {
          const layer = layerRef.current;
          if (!layer) return;
          // A tap within the hit radius of a marker is a tap on that place, whatever is drawn on top.
          const ctm = layer.getScreenCTM();
          const hit =
            ctm &&
            nearestMarker(
              view.nodes,
              (p) => ({
                x: ctm.a * p.x + ctm.c * p.y + ctm.e,
                y: ctm.b * p.x + ctm.d * p.y + ctm.f,
              }),
              { x: e.clientX, y: e.clientY },
            );
          if (hit) {
            onSelectNode(hit.id);
            return;
          }
          const point = screenToMap(layer, e.clientX, e.clientY);
          if (point) onPickPoint(point);
        }}
      >
        <g ref={layerRef}>
          <TerrainLayer terrain={view.terrain} />
          <TerritoryLayer shades={view.territories} />
          {view.routes.map((r) => (
            <line
              key={r.id}
              data-testid={`route-${r.id}`}
              x1={r.from.x}
              y1={r.from.y}
              x2={r.to.x}
              y2={r.to.y}
              vectorEffect="non-scaling-stroke"
              strokeDasharray={r.blocked ? '2 6' : '7 4'}
              strokeWidth={r.highlighted ? 3 : 1.5}
              className={r.highlighted ? 'stroke-amber-300' : 'stroke-neutral-500'}
            />
          ))}
          <PathLayer trail={view.trail} target={view.target} />
          {view.nodes.map((n) => (
            <Node key={n.id} node={n} onSelect={onSelectNode} />
          ))}
          <g pointerEvents="none" aria-hidden="true">
            {labels.map((l) => {
              const node = nodeOf.get(l.id);
              return (
                node && (
                  <NodeLabel key={l.id} label={l} node={node} selected={l.id === selectedId} />
                )
              );
            })}
          </g>
          <IncidentPins pins={view.pins} onSelect={onSelectIncident} />
          {view.player && (
            <g
              data-testid="player-marker"
              data-moving={view.player.moving}
              transform={`translate(${view.player.point.x} ${view.player.point.y})`}
              role="img"
              aria-label={`현재 위치: ${view.player.label}`}
              pointerEvents="none"
            >
              <Fixed>
                <circle r={R * 1.9} className="fill-none stroke-amber-300" strokeWidth={0.7} />
                <circle r={1.6} className="fill-amber-300 stroke-neutral-900" strokeWidth={0.4} />
              </Fixed>
            </g>
          )}
        </g>
      </svg>
      <button
        type="button"
        onClick={zoomedIn ? showAll : showFit}
        className="absolute top-1 right-1 min-h-11 rounded border border-neutral-500 bg-neutral-900/90 px-3 text-sm hover:bg-neutral-800"
      >
        {zoomedIn ? '전체 보기' : '내 위치'}
      </button>
    </div>
  );
}
