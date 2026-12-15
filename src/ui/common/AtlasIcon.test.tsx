import { render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { describe, expect, it } from 'vitest';
import type { AssetManifest } from '@/domain/assets';
import { iconFrame, parseManifest } from '@/domain/assets';
import type { ItemDef } from '@/domain/items';
import { AtlasIcon } from '@/ui/common/AtlasIcon';
import { ItemIcon } from '@/ui/common/ItemIcon';
import { SkillIcon } from '@/ui/common/SkillIcon';
import { AssetsContext } from '@/ui/hooks/assetsContext';

const manifest: AssetManifest = {
  version: 1,
  icons: {
    items: {
      atlas: 'icons/items.png',
      atlas_size: [512, 64],
      frame: [32, 32],
      frames: { wolf_pelt: [32, 0], item_generic_material: [0, 32] },
    },
    skills: {
      atlas: 'icons/skills.png',
      atlas_size: [512, 32],
      frame: [32, 32],
      frames: { a3f09c1d7e42: [0, 0], skill_generic: [32, 0] },
      hashed: true,
    },
  },
};

const wrap = (ui: ReactNode, m: AssetManifest | null = manifest) =>
  render(<AssetsContext value={m}>{ui}</AssetsContext>);
const style = (c: HTMLElement) => (c.querySelector('span[style]') as HTMLElement).style;
const material: ItemDef = { id: 'wolf_pelt', name: '늑대 가죽', kind: 'material', value: 3 };

describe('iconFrame / parseManifest', () => {
  it('finds frames and returns null for unknown names or groups', () => {
    expect(iconFrame(manifest, 'items', 'wolf_pelt')).toMatchObject({
      x: 32,
      y: 0,
      frame: [32, 32],
    });
    expect(iconFrame(manifest, 'items', 'nope')).toBeNull();
    expect(iconFrame(manifest, 'jobs', 'x')).toBeNull();
    expect(iconFrame(null, 'items', 'wolf_pelt')).toBeNull();
  });
  it('drops malformed atlases and non-manifests', () => {
    expect(parseManifest('x')).toBeNull();
    const m = parseManifest({
      version: 1,
      icons: { ok: { ...manifest.icons.items }, bad: { atlas: 1 } },
    });
    expect(Object.keys(m?.icons ?? {})).toEqual(['ok']);
  });
});

describe('AtlasIcon', () => {
  it('cuts the frame with an integer-scaled background position, pixelated', () => {
    const { container } = wrap(
      <AtlasIcon group="items" name="wolf_pelt" scale={2} fallback="fb" />,
    );
    const s = style(container);
    expect(s.width).toBe('64px');
    expect(s.backgroundSize).toBe('1024px 128px');
    expect(s.backgroundPosition).toBe('-64px 0px');
    expect(s.imageRendering).toBe('pixelated');
    expect(s.backgroundImage).toContain('/assets/icons/items.png');
  });
  it('draws the fallback when the manifest or the frame is missing', () => {
    wrap(<AtlasIcon group="items" name="nope" fallback="fb-1" />);
    expect(screen.getByText('fb-1')).toBeInTheDocument();
    wrap(<AtlasIcon group="items" name="wolf_pelt" fallback="fb-2" />, null);
    expect(screen.getByText('fb-2')).toBeInTheDocument();
  });
});

describe('ItemIcon / SkillIcon', () => {
  it('uses the item frame, then the category frame, then the glyph', () => {
    const a = wrap(<ItemIcon def={material} />);
    expect(style(a.container).backgroundPosition).toBe('-32px 0px');
    a.unmount();
    const b = wrap(<ItemIcon def={{ ...material, id: 'unknown_ore' }} />);
    expect(style(b.container).backgroundPosition).toBe('0px -32px');
    b.unmount();
    const c = wrap(<ItemIcon def={material} />, null);
    expect(c.container.textContent).toBe('◆');
  });
  it('maps a skill by its hashed icon name and falls back to the generic frame', () => {
    const a = wrap(<SkillIcon kind="active" icon="a3f09c1d7e42" />);
    expect(style(a.container).backgroundPosition).toBe('0px 0px');
    a.unmount();
    const b = wrap(<SkillIcon kind="active" />);
    expect(style(b.container).backgroundPosition).toBe('-32px 0px');
    b.unmount();
    const c = wrap(<SkillIcon kind="passive" />, null);
    expect(c.container.textContent).toBe('◈');
  });
});
