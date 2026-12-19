import type { GameSeconds, LocationId } from './types';

/**
 * "주변" (what is around the character), server PR #83 and `docs/design/15` "PHASE 1 주변 계약".
 * No coordinates: the server sends a coarse bearing and distance only, and the map never draws
 * these entries. Enum-like fields are open strings on the wire (unknown values are shown as sent);
 * the `Known*` unions list what the client has labels for.
 */

export type NearbyId = string;

export const NEARBY_KINDS = [
  'monster_group',
  'traveller',
  'caravan',
  'patrol',
  'landmark',
  'sign',
] as const;
export type KnownNearbyKind = (typeof NEARBY_KINDS)[number];

/** `near` · `far` · `sign` (perception tiers). */
export type NearbyTier = 'near' | 'far' | 'sign' | (string & Record<never, never>);
export type NearbyAttitude =
  'hostile' | 'neutral' | 'friendly' | 'unknown' | (string & Record<never, never>);
export type NearbySize = 'one' | 'few' | 'many' | (string & Record<never, never>);
export type NearbyTrend = 'approaching' | 'receding' | 'steady' | (string & Record<never, never>);
export type Bearing =
  'n' | 'ne' | 'e' | 'se' | 's' | 'sw' | 'w' | 'nw' | (string & Record<never, never>);

export interface NearbyEntry {
  /** `rm_<n>` (roamer) or `loc_<location id>` (landmark); stable only while visible. */
  id: NearbyId;
  kind: KnownNearbyKind | (string & Record<never, never>);
  tier: NearbyTier;
  label: string;
  size?: NearbySize;
  attitude: NearbyAttitude;
  bearing: Bearing;
  distance_km: number;
  trend?: NearbyTrend;
  /** Landmarks only. */
  location_id?: LocationId;
  /** Near monster groups only (D-045 B): the group holds a notable individual. Never on far entries or signs. */
  notable?: boolean;
  /** A hostile monster group close enough to start a fight (server decides; absent = false). */
  engageable?: boolean;
  /** Another player's fight holds this entry ("조우 중", D-190): approaching or fighting it is rejected with `ENCOUNTER_LOCKED`. Absent = false. */
  engaged?: boolean;
}

export interface Nearby {
  radius_km: number;
  entries: NearbyEntry[];
  /** Game second the server computed this list. */
  as_of_seconds: GameSeconds;
}

/**
 * `nearby_updated` carries the whole list. It has no `seq` and no `state_version`, so it may
 * arrive out of order with a snapshot: an older list never replaces a newer one.
 */
export function replaceNearby(current: Nearby | undefined, incoming: Nearby): Nearby {
  return current && current.as_of_seconds > incoming.as_of_seconds ? current : incoming;
}

const BEARING_LABELS: Record<string, string> = {
  n: '북',
  ne: '북동',
  e: '동',
  se: '남동',
  s: '남',
  sw: '남서',
  w: '서',
  nw: '북서',
};
const KIND_LABELS: Record<string, string> = {
  monster_group: '몬스터',
  traveller: '여행자',
  caravan: '상단',
  patrol: '순찰',
  landmark: '장소',
  sign: '흔적',
};
const ATTITUDE_LABELS: Record<string, string> = {
  hostile: '적대',
  neutral: '중립',
  friendly: '우호',
  unknown: '불명',
};
const SIZE_LABELS: Record<string, string> = { one: '1', few: '소수', many: '다수' };
const TREND_LABELS: Record<string, string> = {
  approaching: '접근 중',
  receding: '멀어짐',
  steady: '제자리',
};

const fallback = (table: Record<string, string>, key: string) => table[key] ?? key;

export const bearingLabel = (b: Bearing) => fallback(BEARING_LABELS, b);
export const nearbyKindLabel = (k: string) => fallback(KIND_LABELS, k);
export const attitudeLabel = (a: NearbyAttitude) => fallback(ATTITUDE_LABELS, a);
export const sizeLabel = (s: NearbySize) => fallback(SIZE_LABELS, s);
export const trendLabel = (t: NearbyTrend) => fallback(TREND_LABELS, t);

/** A close fight the player can start: the server's `engageable`, unless another player's fight already holds it. */
export const canEngage = (e: Pick<NearbyEntry, 'engageable' | 'engaged'>): boolean =>
  e.engageable === true && e.engaged !== true;
