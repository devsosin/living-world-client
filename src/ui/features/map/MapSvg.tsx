import { useMemo, type KeyboardEvent } from 'react';
import type { MapPoint } from '@/domain/map';
import type { LocationId } from '@/domain/types';
import { PathLayer } from './PathLayer';
import { TerrainLayer } from './TerrainLayer';
import { screenToMap } from './screenToMap';
import { SHAPE_LABEL, type MapView, type NodeMarker, type NodeShape } from './mapView';
import { placeLabels, type PlacedLabel } from './labelLayout';
import { MAP_VIEWBOX, useMapZoom } from './useMapZoom';

interface Props {
  view: MapView;
  onSelectNode: (id: LocationId) => void;
  /** A tap/click on open ground (not on a node), in map coordinates. */
  onPickPoint: (point: MapPoint) => void;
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
      <circle r={R * 2} className="focus fill-transparent stroke-transparent" strokeWidth={0.6} />
      <NodeGlyph
        shape={node.shape}
        className={`${FILL[node.shape]} ${node.selected ? 'stroke-white' : 'stroke-neutral-900'}`}
      />
    </g>
  );
}

/** Name with a dark halo so it stays readable over terrain and route lines. */
function NodeLabel({
  label,
  text,
  selected,
}: {
  label: PlacedLabel;
  text: string;
  selected: boolean;
}) {
  return (
    <text
      data-testid={`label-${label.id}`}
      x={label.x}
      y={label.y}
      textAnchor={label.anchor}
      fontSize={label.fontSize}
      fontWeight={selected ? 700 : 500}
      strokeWidth={label.fontSize * 0.28}
      strokeLinejoin="round"
      paintOrder="stroke"
      className={`stroke-neutral-950 ${selected ? 'fill-amber-200' : 'fill-neutral-100'}`}
    >
      {text}
    </text>
  );
}

/**
 * SVG renderer for a `MapView`. Clicks only choose a target; the move itself is confirmed in the
 * panel below the map and nothing here is sent to the server.
 */
export function MapSvg({ view, onSelectNode, onPickPoint }: Props) {
  const { svgRef, layerRef, k, pxPerUnit } = useMapZoom();
  const labels = useMemo(
    () => placeLabels(view.nodes, view.player?.point ?? null, pxPerUnit, k),
    [view.nodes, view.player, pxPerUnit, k],
  );
  const nameOf = useMemo(() => new Map(view.nodes.map((n) => [n.id, n.name])), [view.nodes]);
  const selectedId = view.nodes.find((n) => n.selected)?.id;
  const { x, y, size } = MAP_VIEWBOX;
  return (
    <svg
      ref={svgRef}
      viewBox={`${x} ${y} ${size} ${size}`}
      role="group"
      aria-label="월드 지도"
      className="h-full w-full touch-none select-none"
      onClick={(e) => {
        const layer = layerRef.current;
        const point = layer && screenToMap(layer, e.clientX, e.clientY);
        if (point) onPickPoint(point);
      }}
    >
      <g ref={layerRef}>
        <TerrainLayer terrain={view.terrain} />
        {view.routes.map((r) => (
          <line
            key={r.id}
            data-testid={`route-${r.id}`}
            x1={r.from.x}
            y1={r.from.y}
            x2={r.to.x}
            y2={r.to.y}
            strokeDasharray={r.blocked ? '0.8 1.6' : '2 1.4'}
            strokeWidth={r.highlighted ? 1 : 0.6}
            className={r.highlighted ? 'stroke-amber-300' : 'stroke-neutral-500'}
          />
        ))}
        <PathLayer trail={view.trail} target={view.target} />
        {view.nodes.map((n) => (
          <Node key={n.id} node={n} onSelect={onSelectNode} />
        ))}
        <g pointerEvents="none" aria-hidden="true">
          {labels.map((l) => (
            <NodeLabel
              key={l.id}
              label={l}
              text={nameOf.get(l.id) ?? ''}
              selected={l.id === selectedId}
            />
          ))}
        </g>
        {view.player && (
          <g
            data-testid="player-marker"
            data-moving={view.player.moving}
            transform={`translate(${view.player.point.x} ${view.player.point.y})`}
            role="img"
            aria-label={`현재 위치: ${view.player.label}`}
            pointerEvents="none"
          >
            <circle r={R * 1.9} className="fill-none stroke-amber-300" strokeWidth={0.7} />
            <circle r={1.6} className="fill-amber-300 stroke-neutral-900" strokeWidth={0.4} />
          </g>
        )}
      </g>
    </svg>
  );
}
