import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { parseManifest } from '@/domain/assets';
import { AssetsContext } from '@/ui/hooks/assetsContext';
import { Food } from './Food';

const m = parseManifest({
  version: 1,
  icons: {
    ui: {
      atlas: 'icons/ui.png',
      atlas_size: [512, 32],
      frame: [32, 32],
      frames: { icon_food: [0, 0] },
    },
  },
});

describe('Food', () => {
  it('draws the icon_food frame before the number', () => {
    const { container } = render(
      <AssetsContext value={m}>
        <Food amount={7} />
      </AssetsContext>,
    );
    expect(screen.getByText('7')).toBeTruthy();
    expect(container.querySelector('span[style]')).not.toBeNull();
  });
  it('shows only the number without assets', () => {
    const { container } = render(<Food amount={7} />);
    expect(screen.getByText('7')).toBeTruthy();
    expect(container.querySelector('span[style]')).toBeNull();
  });
});
