import { select } from 'd3-selection';
import { zoom, zoomIdentity, type ZoomBehavior } from 'd3-zoom';
import { useCallback, useEffect, useRef, useState } from 'react';
import type { MapPoint } from '@/domain/map';
import { fitTransform } from './mapFit';

/** Map coordinates are 0..100; pan stays near the drawing, zoom 1x..8x. */
export const MAP_VIEWBOX = { x: -8, y: -8, size: 116 };
const MAX_ZOOM = 8;
/** A single-node window would be silly big; cap the automatic fit lower than the manual zoom. */
const MAX_FIT_ZOOM = 5;

/**
 * Pan/zoom with d3-zoom. The transform is applied to the layer element directly (no React
 * re-render per wheel event); the layer also gets a `--k` CSS variable so markers and labels can
 * keep a constant screen size (`scale(1 / k)`). On mount the view fits `fitPoints` (locations +
 * player); `showFit` / `showAll` switch between that and the whole map.
 *
 * Returns refs for the `<svg>` and the zoomed `<g>`, the zoom factor and screen px per map unit
 * at zoom 1 (both needed by the label layout).
 */
export function useMapZoom(fitPoints: MapPoint[], onTransform?: () => void) {
  const svgRef = useRef<SVGSVGElement>(null);
  const layerRef = useRef<SVGGElement>(null);
  const behaviorRef = useRef<ZoomBehavior<SVGSVGElement, unknown> | null>(null);
  const pointsRef = useRef(fitPoints);
  const onTransformRef = useRef(onTransform);
  useEffect(() => {
    pointsRef.current = fitPoints;
    onTransformRef.current = onTransform;
  }, [fitPoints, onTransform]);
  const [k, setK] = useState(1);
  const [pxPerUnit, setPxPerUnit] = useState(3);

  const apply = useCallback((points: MapPoint[], maxZoom: number) => {
    const svg = svgRef.current;
    const behavior = behaviorRef.current;
    if (!svg || !behavior) return;
    const t = fitTransform(points, MAP_VIEWBOX, 1, maxZoom);
    select(svg).call(behavior.transform, zoomIdentity.translate(t.x, t.y).scale(t.k));
  }, []);
  const showFit = useCallback(() => apply(pointsRef.current, MAX_FIT_ZOOM), [apply]);
  const showAll = useCallback(() => apply([], MAX_FIT_ZOOM), [apply]);

  useEffect(() => {
    const svg = svgRef.current;
    const layer = layerRef.current;
    if (!svg || !layer) return;
    const { x, y, size } = MAP_VIEWBOX;
    const behavior = zoom<SVGSVGElement, unknown>()
      .scaleExtent([1, MAX_ZOOM])
      .extent([
        [x, y],
        [x + size, y + size],
      ])
      .translateExtent([
        [x, y],
        [x + size, y + size],
      ])
      .on('zoom', (event) => {
        layer.setAttribute('transform', event.transform.toString());
        layer.style.setProperty('--k', String(event.transform.k));
        setK(Math.round(event.transform.k * 20) / 20);
        onTransformRef.current?.();
      });
    behaviorRef.current = behavior;
    // Double click/tap must not zoom: a second tap is a new target.
    select(svg).call(behavior).on('dblclick.zoom', null);
    const measure = () => {
      const { width, height } = svg.getBoundingClientRect();
      if (width > 0 && height > 0) {
        const ppu = Math.min(width, height) / size;
        layer.style.setProperty('--ppu', String(ppu));
        setPxPerUnit(ppu);
      }
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(svg);
    showFit();
    return () => {
      ro?.disconnect();
      select(svg).on('.zoom', null);
      behaviorRef.current = null;
    };
  }, [showFit]);
  return { svgRef, layerRef, k, pxPerUnit, showFit, showAll };
}
