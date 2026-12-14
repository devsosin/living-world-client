import type { ItemDef } from '@/domain/items';

/**
 * Item icon. No image assets exist yet, so this draws the design/25 fallback (a plain glyph per
 * category). When the manifest brings real icons the `<img>` goes in here and callers stay as they are.
 */
const GLYPH: Record<string, string> = {
  weapon_sword: '⚔',
  weapon_staff: '✦',
  weapon_dagger: '†',
  weapon_bow: '➶',
  armor: '▣',
  accessory: '◎',
  consumable: '✚',
  material: '◆',
};

function itemGlyphKey(def: ItemDef | undefined): string {
  if (!def) return 'material';
  if (def.kind === 'equipment') {
    if (def.slot === 'weapon') return `weapon_${def.weapon_type ?? 'sword'}`;
    return def.slot === 'armor' ? 'armor' : 'accessory';
  }
  return def.kind;
}

export function ItemIcon({ def, className }: { def: ItemDef | undefined; className?: string }) {
  const glyph = GLYPH[itemGlyphKey(def)] ?? '◆';
  return (
    <span
      aria-hidden="true"
      className={`inline-block w-5 text-center leading-none ${className ?? ''}`}
    >
      {glyph}
    </span>
  );
}
