import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type KeyboardEvent,
  type ReactNode,
} from 'react';
import type { LocationKind, MapPoint } from '@/domain/map';
import type { LocationId } from '@/domain/types';
import { Fixed } from './Fixed';
import { HintArrow } from './HintArrow';
import type { ExplorationHint } from '@/domain/specialActions';
import { PathLayer } from './PathLayer';
import { IncidentPins } from './IncidentPins';
import { PartyPins } from './PartyPins';
import { CoverLayer } from './CoverLayer';
import { AtlasSvgIcon } from '@/ui/common/AtlasSvgIcon';
import { useHasIcon } from '@/ui/hooks/useHasIcon';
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
  /** Controls drawn over the map's top-left corner (layer switches, legend). */
  controls?: ReactNode;
  /** While moving: a one-tap "이동 취소" pill on the destination marker (server `cancel_move`). */
  onCancelMove?: () => void;
  cancelDisabled?: boolean;
  /** Map-level actions under the reset-view button (top-right), e.g. cancelling the move in progress. */
  actions?: ReactNode;
  /**
   * Popup anchored at a map point (e.g. the chosen destination). It floats over the map and never
   * changes its size; the placement tells it where the anchor is on screen.
   */
  popup?: (placement: PopupPlacement) => ReactNode;
  popupAnchor?: MapPoint | null;
  /** Automatic-discovery hint (`exploration.hint`); step 2 draws a dotted arrow from the player. */
  hint?: ExplorationHint;
}

export interface PopupPlacement {
  /** Anchor in px relative to the map box, or null while unknown. */
  anchor: { x: number; y: number } | null;
  /** Map box size in px. */
  width: number;
  height: number;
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

const NODE_ICON: Partial<Record<LocationKind, string>> = {
  settlement: 'node_settlement',
  stronghold: 'node_stronghold',
  trade_road: 'node_trade_road',
  wilderness: 'node_wilderness',
  dungeon: 'node_dungeon',
};
const ICON_SIZE = R * 2.4;

/** The node's icon (map atlas) with a ring for selection / contest; the shape glyph when there is no icon. */
function NodeShapeOrIcon({ node }: { node: NodeMarker }) {
  const name = NODE_ICON[node.kind];
  const has = useHasIcon('map', name);
  if (name && has) {
    return (
      <>
        <AtlasSvgIcon
          group="map"
          name={name}
          x={-ICON_SIZE / 2}
          y={-ICON_SIZE / 2}
          size={ICON_SIZE}
        />
        {node.shape === 'contested' && (
          <AtlasSvgIcon
            group="map"
            name="badge_contested"
            x={ICON_SIZE * 0.1}
            y={-ICON_SIZE * 0.75}
            size={ICON_SIZE * 0.55}
          />
        )}
        {(node.selected || node.shape === 'contested') && (
          <circle
            r={ICON_SIZE * 0.62}
            fill="none"
            strokeWidth={0.7}
            strokeDasharray={node.selected ? undefined : '1.6 1.2'}
            className={node.selected ? 'stroke-white' : 'stroke-rose-500'}
          />
        )}
      </>
    );
  }
  return (
    <NodeGlyph
      shape={node.shape}
      className={`${FILL[node.shape]} ${node.selected ? 'stroke-white' : 'stroke-neutral-900'}`}
    />
  );
}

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
        <NodeShapeOrIcon node={node} />
      </Fixed>
    </g>
  );
}

/** Destination marker's cancel pill: 64x28 px drawn, 64x44 px tappable, above the marker. */
function CancelPill({
  at,
  disabled,
  onCancel,
}: {
  at: MapPoint;
  disabled: boolean;
  onCancel: () => void;
}) {
  const fire = () => {
    if (!disabled) onCancel();
  };
  return (
    <g
      data-testid="cancel-move-marker"
      transform={`translate(${at.x} ${at.y})`}
      role="button"
      tabIndex={0}
      aria-label="이동 취소"
      aria-disabled={disabled}
      className={`outline-none focus-visible:[&_.pill]:stroke-white ${disabled ? 'opacity-50' : 'cursor-pointer'}`}
      onClick={(e) => {
        e.stopPropagation();
        fire();
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          fire();
        }
      }}
    >
      <Fixed px>
        <rect x={-32} y={-68} width={64} height={44} className="fill-transparent" />
        <line x1={0} y1={-24} x2={0} y2={-8} strokeWidth={1.5} className="stroke-red-300" />
        <rect
          x={-32}
          y={-60}
          width={64}
          height={28}
          rx={8}
          strokeWidth={1.5}
          className="pill fill-red-900 stroke-red-300"
        />
        <text
          y={-41}
          textAnchor="middle"
          fontSize={13}
          fontWeight={700}
          className="fill-red-50"
          pointerEvents="none"
        >
          ✕ 취소
        </text>
      </Fixed>
    </g>
  );
}

const PIN_SIZE = R * 3;

/** `marker_player` pin with its tip on the position; the ring-and-dot marker without the asset. */
function PlayerPin() {
  if (useHasIcon('map', 'marker_player')) {
    return (
      <AtlasSvgIcon
        group="map"
        name="marker_player"
        x={-PIN_SIZE / 2}
        y={-PIN_SIZE}
        size={PIN_SIZE}
      />
    );
  }
  return (
    <>
      <circle r={R * 1.9} className="fill-none stroke-amber-300" strokeWidth={0.7} />
      <circle r={1.6} className="fill-amber-300 stroke-neutral-900" strokeWidth={0.4} />
    </>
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
export function MapSvg({
  view,
  onSelectNode,
  onPickPoint,
  onSelectIncident,
  controls,
  actions,
  onCancelMove,
  cancelDisabled = false,
  popup,
  popupAnchor,
  hint,
}: Props) {
  const boxRef = useRef<HTMLDivElement>(null);
  const [placement, setPlacement] = useState<PopupPlacement>({ anchor: null, width: 0, height: 0 });
  const measureRef = useRef<() => void>(() => undefined);
  const onTransform = useCallback(() => measureRef.current(), []);
  const fitPoints = useMemo(
    () => [...view.nodes.map((n) => n.point), ...(view.player ? [view.player.point] : [])],
    [view.nodes, view.player],
  );
  const { svgRef, layerRef, k, pxPerUnit, showFit, showAll } = useMapZoom(fitPoints, onTransform);
  const labels = useMemo(
    () => placeLabels(view.nodes, view.player?.point ?? null, pxPerUnit, k),
    [view.nodes, view.player, pxPerUnit, k],
  );
  const nodeOf = useMemo(() => new Map(view.nodes.map((n) => [n.id, n])), [view.nodes]);
  const selectedId = view.nodes.find((n) => n.selected)?.id;
  // Screen position of the popup anchor: re-measured on pan/zoom (zoom hook), resize and when the
  // anchor changes.
  useEffect(() => {
    measureRef.current = () => {
      const box = boxRef.current;
      const ctm = layerRef.current?.getScreenCTM?.();
      if (!box) return;
      const rect = box.getBoundingClientRect();
      const anchor =
        popupAnchor && ctm
          ? {
              x: ctm.a * popupAnchor.x + ctm.c * popupAnchor.y + ctm.e - rect.left,
              y: ctm.b * popupAnchor.x + ctm.d * popupAnchor.y + ctm.f - rect.top,
            }
          : null;
      setPlacement((p) =>
        p.anchor?.x === anchor?.x &&
        p.anchor?.y === anchor?.y &&
        p.width === rect.width &&
        p.height === rect.height
          ? p
          : { anchor, width: rect.width, height: rect.height },
      );
    };
    measureRef.current();
  }, [popupAnchor, k, pxPerUnit, layerRef]);
  const { x, y, size } = MAP_VIEWBOX;
  const zoomedIn = k > 1.2;
  return (
    <div ref={boxRef} className="relative h-full w-full overflow-hidden">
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
          <CoverLayer terrain={view.terrain} />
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
          {onCancelMove && view.trail?.kind === 'active' && (
            <CancelPill
              at={view.trail.points[view.trail.points.length - 1]!}
              disabled={cancelDisabled}
              onCancel={onCancelMove}
            />
          )}
          <IncidentPins pins={view.pins} onSelect={onSelectIncident} />
          <PartyPins pins={view.party} />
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
                <PlayerPin />
              </Fixed>
              <HintArrow hint={hint} />
            </g>
          )}
        </g>
      </svg>
      <button
        type="button"
        onClick={zoomedIn ? showAll : showFit}
        className="absolute top-1 right-1 min-h-9 pointer-coarse:min-h-11 rounded border border-neutral-500 bg-neutral-900/90 px-2 text-xs hover:bg-neutral-800"
      >
        {zoomedIn ? '전체 보기' : '내 위치'}
      </button>
      {controls && (
        <div className="absolute top-1 left-1 flex max-w-[calc(100%-6rem)] flex-col items-start gap-1">
          {controls}
        </div>
      )}
      {actions && (
        <div className="absolute top-11 right-1 z-20 rounded bg-neutral-900/90">{actions}</div>
      )}
      {popup && popupAnchor && popup(placement)}
    </div>
  );
}
