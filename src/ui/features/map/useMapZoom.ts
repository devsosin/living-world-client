import { select } from 'd3-selection';
import { zoom } from 'd3-zoom';
import { useEffect, useRef } from 'react';

/** Map coordinates are 0..100; pan stays near the drawing, zoom 1x..6x. */
export const MAP_VIEWBOX = { x: -8, y: -8, size: 116 };
const MAX_ZOOM = 6;

/**
 * Pan/zoom with d3-zoom. The transform is applied to the layer element directly (no React
 * re-render per wheel event). Returns refs to attach to the `<svg>` and the zoomed `<g>`.
 */
export function useMapZoom() {
  const svgRef = useRef<SVGSVGElement>(null);
  const layerRef = useRef<SVGGElement>(null);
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
      });
    // Double click/tap must not zoom: a second tap is a new target.
    select(svg).call(behavior).on('dblclick.zoom', null);
    return () => {
      select(svg).on('.zoom', null);
    };
  }, []);
  return { svgRef, layerRef };
}
