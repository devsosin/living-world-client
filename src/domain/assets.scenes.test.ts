import { describe, expect, it } from 'vitest';
import { parseManifest, sceneOf } from '@/domain/assets';

const base = { version: 1, icons: {} };

describe('scene backgrounds', () => {
  const m = parseManifest({
    ...base,
    scenes: {
      scene_terrain_forest_01: { src: 'scenes/scene_terrain_forest_01.webp', size: [1280, 720] },
      broken: { src: 3 },
    },
  });

  it('parses valid entries and drops malformed ones', () => {
    expect(Object.keys(m?.scenes ?? {})).toEqual(['scene_terrain_forest_01']);
  });

  it('looks a scene up by id, null for unknown ids or no manifest', () => {
    expect(sceneOf(m, 'scene_terrain_forest_01')?.src).toBe('scenes/scene_terrain_forest_01.webp');
    expect(sceneOf(m, 'scene_terrain_swamp_01')).toBeNull();
    expect(sceneOf(m, '__proto__')).toBeNull();
    expect(sceneOf(null, 'scene_terrain_forest_01')).toBeNull();
  });
});
