import type { Terrain } from '@/domain/map';

/** Mock terrain for the seed map: a forest around the north forest, hills, a swamp, a lake, mountains. */
export const MOCK_TERRAIN: Terrain = {
  size: 100,
  base: 'plain',
  rects: [
    { terrain: 'forest', x: [18, 46], y: [24, 46] },
    { terrain: 'hills', x: [60, 82], y: [30, 46] },
    { terrain: 'swamp', x: [4, 20], y: [54, 68] },
    { terrain: 'water', x: [46, 58], y: [50, 64] },
    { terrain: 'water', x: [58, 66], y: [56, 60] },
    { terrain: 'mountains', x: [44, 56], y: [4, 30] },
    { terrain: 'mountains', x: [70, 100], y: [14, 24] },
  ],
};
