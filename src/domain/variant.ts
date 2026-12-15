/**
 * Individual variants (D-045 B, `docs/design/26-tamed-growth.md`): a monster may be a "특이한 개체"
 * with a title, a rarity and traits, and every monster has small per-stat rolls. All optional on
 * the wire; an absent `variant` is an ordinary individual and draws nothing extra.
 */

export const VARIANT_RARITIES = ['uncommon', 'rare', 'legendary'] as const;
export type VariantRarity = (typeof VARIANT_RARITIES)[number];

export interface UnitTrait {
  id: string;
  name: string;
  description: string;
}

/** Percent deviation per stat from the species base, e.g. `5` is +5%, `-3` is -3%. */
export type StatRolls = Partial<
  Record<'max_hp' | 'attack' | 'defense' | 'accuracy' | 'evasion', number>
>;

export interface Variant {
  rarity?: VariantRarity;
  title?: string;
  traits?: UnitTrait[];
  stat_rolls?: StatRolls;
}

/** `catalog.unit_traits[]`: the base trait text (a unit's own `traits[].description` has its rolled numbers). */
export interface UnitTraitDef extends UnitTrait {
  species: string;
}

const RARITY_LABEL: Record<VariantRarity, string> = {
  uncommon: '특이',
  rare: '희귀',
  legendary: '전설',
};
/** Shape marks so rarity never depends on colour alone. */
const RARITY_MARK: Record<VariantRarity, string> = { uncommon: '◇', rare: '◆', legendary: '★' };

/** Dark-surface chip colours (the app has one dark theme); the label and mark are always printed. */
export const RARITY_CLASS: Record<VariantRarity, string> = {
  uncommon: 'border-sky-400/70 bg-sky-950/60 text-sky-200',
  rare: 'border-fuchsia-400/70 bg-fuchsia-950/60 text-fuchsia-200',
  legendary: 'border-amber-300/80 bg-amber-950/60 text-amber-200',
};
/** SVG stroke for the battle field ring. */
export const RARITY_STROKE: Record<VariantRarity, string> = {
  uncommon: 'stroke-sky-300',
  rare: 'stroke-fuchsia-300',
  legendary: 'stroke-amber-300',
};

const STAT_LABEL: Record<string, string> = {
  max_hp: '최대 HP',
  attack: '공격',
  defense: '방어',
  accuracy: '명중',
  evasion: '회피',
};
const STAT_ORDER = ['max_hp', 'attack', 'defense', 'accuracy', 'evasion'] as const;

export const isVariantRarity = (v: unknown): v is VariantRarity =>
  VARIANT_RARITIES.includes(v as VariantRarity);

export interface Deviation {
  stat: string;
  label: string;
  percent: number;
  /** "+5%" / "−3%" (a real minus sign). */
  text: string;
}

export interface VariantView {
  /** A rarity the client knows; a newer server's unknown value reads as no rarity. */
  rarity?: VariantRarity;
  rarityLabel?: string;
  mark?: string;
  title?: string;
  traits: UnitTrait[];
  /** Non-zero rolls only, in a fixed order. */
  deviations: Deviation[];
  /** Has a rarity, a title or a trait: shown as "특이한 개체". Rolls alone make an ordinary individual. */
  notable: boolean;
}

export const percentText = (p: number): string =>
  `${p > 0 ? '+' : p < 0 ? '−' : ''}${Math.abs(p)}%`;

/** `null` when the unit has no variant block, so callers draw nothing for old responses. */
export function variantView(
  variant: Variant | undefined | null,
  traitDefs: readonly UnitTraitDef[] = [],
): VariantView | null {
  if (!variant || typeof variant !== 'object') return null;
  const rarity = isVariantRarity(variant.rarity) ? variant.rarity : undefined;
  const traits = (Array.isArray(variant.traits) ? variant.traits : []).map((t) => ({
    ...t,
    description: t.description || traitDefs.find((d) => d.id === t.id)?.description || '',
  }));
  const deviations = STAT_ORDER.flatMap((stat) => {
    const p = variant.stat_rolls?.[stat];
    return typeof p === 'number' && p !== 0
      ? [{ stat, label: STAT_LABEL[stat]!, percent: p, text: percentText(p) }]
      : [];
  });
  const title = variant.title || undefined;
  return {
    rarity,
    rarityLabel: rarity && RARITY_LABEL[rarity],
    mark: rarity && RARITY_MARK[rarity],
    title,
    traits,
    deviations,
    notable: rarity !== undefined || title !== undefined || traits.length > 0,
  };
}

/** "◆ 희귀 철갑 멧돼지" style one-liner for logs and accessible names. */
export function variantSummary(view: VariantView, fallbackName = ''): string {
  return [view.mark, view.rarityLabel, view.title ?? fallbackName].filter(Boolean).join(' ');
}

/** The hint the nearby list shows for a near monster group the server marked notable. */
export const NOTABLE_LABEL = '특이한 개체';

/** True for a near monster group the server marked notable; far entries and signs never show it. */
export const isNotable = (e: { kind: string; tier: string; notable?: boolean }): boolean =>
  e.notable === true && e.kind === 'monster_group' && e.tier === 'near';
