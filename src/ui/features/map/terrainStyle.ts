import type { TerrainKind } from '@/domain/map';

/** Terrain look: a fill plus a Korean name for the legend. Colour is paired with the legend, not alone. */
export const TERRAIN_STYLE: Record<TerrainKind, { fill: string; label: string }> = {
  plain: { fill: 'fill-lime-950', label: '평지' },
  forest: { fill: 'fill-green-900', label: '숲' },
  hills: { fill: 'fill-amber-900', label: '구릉' },
  mountains: { fill: 'fill-stone-600', label: '산지' },
  swamp: { fill: 'fill-teal-900', label: '늪' },
  water: { fill: 'fill-sky-900', label: '물 (통행 불가)' },
};

export const TERRAIN_ORDER: TerrainKind[] = [
  'plain',
  'forest',
  'hills',
  'mountains',
  'swamp',
  'water',
];
