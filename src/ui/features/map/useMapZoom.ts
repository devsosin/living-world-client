import { select } from 'd3-selection';
import { zoom } from 'd3-zoom';
import { useEffect, useRef, useState } from 'react';

/** Map coordinates are 0..100; pan stays near the drawing, zoom 1x..6x. */
export const MAP_VIEWBOX = { x: -8, y: -8, size: 116 };
const MAX_ZOOM = 6;

/**
 * Pan/zoom with d3-zoom. The transform is applied to the layer element directly (no React
 * re-render per wheel event). Returns refs to attach to the `<svg>` and the zoomed `<g>`, plus
 * the zoom factor (rounded to 0.25 steps so labels re-layout rarely) and screen px per map unit
 * at zoom 1, which the label layout needs.
 */
export function useMapZoom() {
  const svgRef = useRef<SVGSVGElement>(null);
  const layerRef = useRef<SVGGElement>(null);
  const [k, setK] = useState(1);
  const [pxPerUnit, setPxPerUnit] = useState(3);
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
        setK(Math.round(event.transform.k * 4) / 4);
      });
    // Double click/tap must not zoom: a second tap is a new target.
    select(svg).call(behavior).on('dblclick.zoom', null);
    const measure = () => {
      const { width, height } = svg.getBoundingClientRect();
      if (width > 0 && height > 0) setPxPerUnit(Math.min(width, height) / size);
    };
    measure();
    const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
    ro?.observe(svg);
    return () => {
      ro?.disconnect();
      select(svg).on('.zoom', null);
    };
  }, []);
  return { svgRef, layerRef, k, pxPerUnit };
}
