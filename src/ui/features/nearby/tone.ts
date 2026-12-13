import type { NearbyEntry } from '@/domain/nearby';
import type { AttitudeTone } from '@/domain/nearbyView';

/** Chip colours per attitude. The word is always printed too (colour is never the only signal). */
export const TONE_CLASS: Record<AttitudeTone, string> = {
  hostile: 'border-red-400/70 bg-red-950/60 text-red-200',
  friendly: 'border-emerald-400/70 bg-emerald-950/60 text-emerald-200',
  neutral: 'border-sky-400/60 bg-sky-950/50 text-sky-200',
  unknown: 'border-neutral-500 bg-neutral-800 text-neutral-300',
};

const KIND_ICONS: Record<string, string> = {
  monster_group: '🐺',
  traveller: '🧳',
  caravan: '🛒',
  patrol: '🛡️',
  landmark: '🏚️',
  sign: '👣',
};

/** Decorative; the kind is also readable as text in the sheet and the item's accessible name. */
export const kindIcon = (kind: NearbyEntry['kind']): string => KIND_ICONS[kind] ?? '❔';
