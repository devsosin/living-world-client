import { render } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { parseManifest } from '@/domain/assets';
import { AssetsContext } from '@/ui/hooks/assetsContext';
import { CoverLayer } from './CoverLayer';

const withCover = parseManifest({
  version: 1,
  icons: {},
  map: { world_base: { src: 'map/world_base.png', size: [1254, 1254], bounds: [0, 0, 100, 100] } },
});

const draw = (m: ReturnType<typeof parseManifest>) =>
  render(
    <AssetsContext value={m}>
      <svg>
        <CoverLayer terrain={null} />
      </svg>
    </AssetsContext>,
  );

describe('CoverLayer', () => {
  it('draws world_base over its bounds and no SVG terrain', () => {
    const { container } = draw(withCover);
    const img = container.querySelector('image[data-testid="map-cover"]');
    expect(img?.getAttribute('href')).toBe('/assets/map/world_base.png');
    expect(img?.getAttribute('width')).toBe('100');
    expect(img?.getAttribute('preserveAspectRatio')).toBe('none');
    expect(container.querySelector('[data-testid="terrain"]')).toBeNull();
  });
  it('falls back to the SVG terrain without the asset', () => {
    const { container } = draw(parseManifest({ version: 1, icons: {} }));
    expect(container.querySelector('image')).toBeNull();
    expect(container.querySelector('[data-testid="terrain"]')).not.toBeNull();
  });
  it('drops malformed covers', () => {
    const m = parseManifest({
      version: 1,
      map: { world_base: { src: 'x', size: [1, 1], bounds: [0, 0, 0, 0] } },
    });
    expect(m?.map).toEqual({});
  });
});
