import type { Terrain } from '@/domain/map';

/** Terrain of the server's static_world.json (PR #44): forest, hills, mountains, a river with a ford, a lake, a swamp. */
export const MOCK_TERRAIN: Terrain = {
  size: 100,
  base: 'plain',
  rects: [
    { terrain: 'mountains', x: [0, 12], y: [40, 70] },
    { terrain: 'forest', x: [15, 45], y: [25, 62] },
    { terrain: 'forest', x: [0, 25], y: [8, 24] },
    { terrain: 'hills', x: [50, 70], y: [10, 30] },
    { terrain: 'mountains', x: [72, 99], y: [0, 20] },
    { terrain: 'hills', x: [80, 95], y: [21, 30] },
    { terrain: 'water', x: [48, 49], y: [28, 99] },
    { terrain: 'plain', x: [48, 49], y: [52, 56] },
    { terrain: 'water', x: [55, 65], y: [40, 55] },
    { terrain: 'swamp', x: [60, 85], y: [75, 95] },
  ],
};
