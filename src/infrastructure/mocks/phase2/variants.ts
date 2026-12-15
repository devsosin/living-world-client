import type { Unit } from '@/domain/army';
import type { UnitTraitDef } from '@/domain/variant';
import armyVariants from './fixtures/army_variants.json';
import catalogTraits from './fixtures/catalog_unit_traits.json';

/** Server fixture `phase2/army_variants.json`: an ordinary, uncommon, rare and legendary tamed monster. */
export const MOCK_VARIANT_UNITS = armyVariants.units as unknown as Unit[];

/** Server fixture `phase2/catalog_unit_traits.json`. */
export const MOCK_UNIT_TRAITS = catalogTraits.unit_traits as UnitTraitDef[];
