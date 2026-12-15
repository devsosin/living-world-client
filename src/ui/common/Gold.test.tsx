import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import type { AssetManifest } from '@/domain/assets';
import { AssetsContext } from '@/ui/hooks/assetsContext';
import { Gold } from './Gold';

const manifest: AssetManifest = {
  version: 1,
  icons: {
    ui: {
      atlas: 'icons/ui.png',
      atlas_size: [512, 32],
      frame: [32, 32],
      frames: { icon_gold: [0, 0] },
    },
  },
};
const wrap = (ui: ReactNode, m: AssetManifest | null) =>
  render(<AssetsContext value={m}>{ui}</AssetsContext>);

describe('Gold', () => {
  it('draws the coin before the amount, which stays text', () => {
    const { container } = wrap(<Gold amount={120} />, manifest);
    expect(screen.getByText('120 G')).toBeInTheDocument();
    const icon = container.querySelector('span[style]') as HTMLElement;
    expect(icon.style.backgroundImage).toContain('/assets/icons/ui.png');
    expect(icon.style.width).toBe('32px');
    expect(icon).toHaveAttribute('aria-hidden', 'true');
  });
  it('draws the coin at exactly half size when small', () => {
    const { container } = wrap(<Gold amount={5} small />, manifest);
    const icon = container.querySelector('span[style]') as HTMLElement;
    expect([icon.style.width, icon.style.height]).toEqual(['16px', '16px']);
    expect(icon.style.backgroundSize).toBe('256px 16px');
  });
  it('shows only the text without a manifest or without the frame', () => {
    const none = wrap(<Gold amount={7} />, null);
    expect(screen.getByText('7 G')).toBeInTheDocument();
    expect(none.container.querySelector('span[style]')).toBeNull();
    none.unmount();
    const empty = wrap(<Gold amount={7} />, {
      version: 1,
      icons: { ui: { ...manifest.icons.ui!, frames: {} } },
    });
    expect(empty.container.querySelector('span[style]')).toBeNull();
  });
});
