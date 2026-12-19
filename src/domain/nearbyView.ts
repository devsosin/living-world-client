import type { ActionId } from './actions';
import { bearingLabel, sizeLabel, type Nearby, type NearbyEntry } from './nearby';
import { bearingDegrees, BEARING_ORDER } from './sceneView';

/** How the 주변 tab arranges the server's list (display only; nothing is computed about the world). */

export interface NearbyGroups {
  /** 가까움: shown as a list. */
  near: NearbyEntry[];
  /** 먼 곳 (folded by default). */
  far: NearbyEntry[];
  /** 흔적 (folded by default). */
  sign: NearbyEntry[];
}

/** Closest first inside each tier; a tier value the client does not know counts as far. */
export function groupNearby(nearby: Nearby | undefined): NearbyGroups {
  const groups: NearbyGroups = { near: [], far: [], sign: [] };
  for (const e of nearby?.entries ?? []) {
    (e.tier === 'near' ? groups.near : e.tier === 'sign' ? groups.sign : groups.far).push(e);
  }
  for (const list of [groups.near, groups.far, groups.sign])
    list.sort((a, b) => a.distance_km - b.distance_km);
  return groups;
}

/** One line for the collapsed header: "주변 3 · 적대 1", or "주변 없음". */
export function nearbySummary(nearby: Nearby | undefined): string {
  const entries = nearby?.entries ?? [];
  if (entries.length === 0) return '주변 없음';
  const hostile = entries.filter((e) => e.attitude === 'hostile').length;
  return hostile > 0 ? `주변 ${entries.length} · 적대 ${hostile}` : `주변 ${entries.length}`;
}

/** "북동 1.5 km": 8-way word and the server's rounded distance. */
export function directionText(e: Pick<NearbyEntry, 'bearing' | 'distance_km'>): string {
  const km = Number.isInteger(e.distance_km) ? `${e.distance_km}` : e.distance_km.toFixed(1);
  return `${bearingLabel(e.bearing)} ${km} km`;
}

/** "고블린 무리 · 소수" (size only when the server gave one). */
export function entryTitle(e: Pick<NearbyEntry, 'label' | 'size'>): string {
  return e.size ? `${e.label} · ${sizeLabel(e.size)}` : e.label;
}

export type AttitudeTone = 'hostile' | 'friendly' | 'neutral' | 'unknown';

/** Colour family only; the chip always carries the word too. */
export function attitudeTone(attitude: string): AttitudeTone {
  return attitude === 'hostile' || attitude === 'friendly' || attitude === 'neutral'
    ? attitude
    : 'unknown';
}

const TREND_ARROWS: Record<string, string> = { approaching: '↘', receding: '↗', steady: '→' };

/** Small arrow beside the distance; empty when the server sent no trend. */
export function trendArrow(trend: string | undefined): string {
  return trend ? (TREND_ARROWS[trend] ?? '') : '';
}

/** Badge text of an entry another player's fight holds (`NearbyEntry.engaged`). */
export const ENGAGED_LABEL = '조우 중';
/** The server's `ENCOUNTER_LOCKED` reason, shown where the approach button would be. */
export const ENCOUNTER_LOCKED_MESSAGE = '이미 조우 중인 개체다';

/** The server offers `approach_nearby` only when nothing else is going on; the client adds no rule of its own. */
export function canApproach(available: readonly ActionId[]): boolean {
  return available.includes('approach_nearby');
}

export interface BearingGroup {
  /** `here` (distance 0), a bearing id, or `other` (a bearing the client does not know). */
  key: string;
  label: string;
  entries: NearbyEntry[];
}

/**
 * The 주변 tab list (design/29 6.2): "여기" first, then north clockwise; empty groups are left out, closest first
 * inside a group. Entries with a bearing the client does not know go last as "그 밖".
 */
export function groupByBearing(nearby: Nearby | undefined): BearingGroup[] {
  const here: NearbyEntry[] = [];
  const other: NearbyEntry[] = [];
  const by = new Map<string, NearbyEntry[]>();
  for (const e of nearby?.entries ?? []) {
    if (e.distance_km === 0) here.push(e);
    else if (bearingDegrees(e.bearing) === null) other.push(e);
    else by.set(e.bearing, [...(by.get(e.bearing) ?? []), e]);
  }
  const closest = (a: NearbyEntry, b: NearbyEntry) => a.distance_km - b.distance_km;
  const groups: BearingGroup[] = [
    { key: 'here', label: '여기', entries: here },
    ...BEARING_ORDER.map((b) => ({ key: b, label: bearingLabel(b), entries: by.get(b) ?? [] })),
    { key: 'other', label: '그 밖', entries: other },
  ];
  for (const g of groups) g.entries.sort(closest);
  return groups.filter((g) => g.entries.length > 0);
}

/** "0.5 km"-step distance for near entries, whole km further out (design/29 6.2); traces show "흔적" instead. */
export function distanceText(e: Pick<NearbyEntry, 'tier' | 'distance_km'>): string {
  if (e.tier === 'sign') return '흔적';
  if (e.distance_km === 0) return '여기';
  const step = e.tier === 'near' ? 0.5 : 1;
  const km = Math.max(step, Math.round(e.distance_km / step) * step);
  return `${Number.isInteger(km) ? km : km.toFixed(1)} km`;
}

/** A hostile entry that is coming closer (raises the tab dot). */
export const isApproachingHostile = (e: Pick<NearbyEntry, 'attitude' | 'trend'>): boolean =>
  e.attitude === 'hostile' && e.trend === 'approaching';
