import type { GameMap, MapPoint } from './map';
import type { SpecialAction } from './specialActions';
import { factionName } from './warView';
import type { WarFront, WorldView } from './world';

/**
 * Display data of the map's front layer (design/40 3.2, server #561). Every number comes from the
 * server (`world.wars[]`); nothing here decides a war.
 */
export interface FrontMarker {
  eventId: string;
  regionName: string;
  attackerName: string;
  defenderName: string;
  /** Where the attacker enters, the defended stronghold, and the front between them (km). */
  entry: MapPoint;
  stronghold: MapPoint;
  point: MapPoint;
  rangeKm: number;
  /** 0..1, the attacker's share of the line. */
  front: number;
  phase: number;
  nextPhaseAtSeconds: number;
  slotsLeft: number;
  /** Degrees on the screen (x right, y down) of the push direction, entry → stronghold. */
  headingDeg: number;
}

/** One marker per war the server could place; a war without `site` is not drawn (its card still shows it). */
export function frontMarkers(map: GameMap, world: WorldView | undefined): FrontMarker[] {
  const factions = world?.factions ?? [];
  return (world?.wars ?? []).flatMap<FrontMarker>((w) => {
    if (!w.site) return [];
    const { entry, stronghold, front_point, skirmish_range_km } = w.site;
    return [
      {
        eventId: w.event_id,
        regionName: map.regions.find((r) => r.id === w.region_id)?.name ?? w.region_id,
        attackerName: factionName(factions, w.attacker),
        defenderName: factionName(factions, w.defender),
        entry,
        stronghold,
        point: front_point,
        rangeKm: skirmish_range_km,
        front: w.front,
        phase: w.phase,
        nextPhaseAtSeconds: w.next_phase_at_seconds,
        slotsLeft: w.slots_left,
        headingDeg: (Math.atan2(stronghold.y - entry.y, stronghold.x - entry.x) * 180) / Math.PI,
      },
    ];
  });
}

export const SLOTS_FULL_NOTE = '접전 중: 자리가 없다';

/** "접전 자리 2" or the full-slots note. */
export function slotsLabel(slotsLeft: number): string {
  return slotsLeft > 0 ? `접전 자리 ${slotsLeft}` : SLOTS_FULL_NOTE;
}

/** What joining gives, shown on the front card and next to the button (numbers are the server's, so none here). */
export const JOIN_BENEFIT =
  '이기면 방어선의 전선이 밀리고 전쟁 진행도에 기여로 쌓입니다. 지거나 도망치면 반영되지 않습니다.';

/** Short reasons for a refused `join_skirmish`, by the server's error code. */
const SKIRMISH_REJECTIONS: Record<string, string> = {
  INVALID_ACTION: '접전지에서 너무 멀다. 전선 표시 가까이로 가자',
  TARGET_NOT_FOUND: '이미 끝난 전쟁이다',
  ENCOUNTER_LOCKED: SLOTS_FULL_NOTE,
  IN_BATTLE: '전투 중에는 참가할 수 없다',
};

/** The player's text for a refusal; any other code keeps the server's own message. */
export function skirmishRejection(code: string | undefined, message: string): string {
  return (code && SKIRMISH_REJECTIONS[code]) || message;
}

export interface SkirmishOffer {
  special: SpecialAction;
  /** The war it belongs to; absent when `world.wars[]` lacks it (older snapshot). */
  war?: WarFront;
  regionName: string;
  slotsLeft: number | undefined;
}

/**
 * "접전 참가" offers: the server lists `join_skirmish` in `special_actions[]` while the character stands
 * within the skirmish range and until the phase ends; an offer with no slot left is shown but cannot be sent.
 */
export function skirmishOffers(
  specials: readonly SpecialAction[] | undefined,
  map: GameMap,
  world: WorldView | undefined,
  nowSeconds?: number,
): SkirmishOffer[] {
  return (specials ?? []).flatMap<SkirmishOffer>((s) => {
    if (s.action_id !== 'join_skirmish') return [];
    if (
      nowSeconds !== undefined &&
      s.expires_at_seconds !== undefined &&
      s.expires_at_seconds <= nowSeconds
    )
      return [];
    const war = world?.wars?.find((w) => w.event_id === s.target_id);
    const regionId = war?.region_id;
    return [
      {
        special: s,
        war,
        regionName: map.regions.find((r) => r.id === regionId)?.name ?? '국경',
        slotsLeft: war?.slots_left,
      },
    ];
  });
}

/** Can the button send? Unknown slots (no war entry) is left to the server. */
export const canJoin = (o: SkirmishOffer): boolean => o.slotsLeft === undefined || o.slotsLeft > 0;

/** Event ids with a front marker: their "!" pin would sit on the same place, so the pin is dropped. */
export function warEventIds(markers: readonly FrontMarker[]): Set<string> {
  return new Set(markers.map((m) => m.eventId));
}

/** Banner and headline of a skirmish's result (`battle_started.setting.front` marks the fight as one). */
export function skirmishResult(type: string): { banner: string; title: string; note: string } {
  if (type === 'victory')
    return {
      banner: 'war_victory',
      title: '접전 승리',
      note: '방어선의 전선이 밀리고 전쟁 진행도에 기여가 쌓입니다. 전선 마커는 다음 단계 보고 때 움직입니다.',
    };
  if (type === 'defeat')
    return {
      banner: 'war_defeat',
      title: '접전 패배',
      note: '이 접전은 전선과 진행도에 반영되지 않습니다.',
    };
  return {
    banner: 'war_border_conflict',
    title: '접전 종료',
    note: '승리하지 못한 접전은 전선과 진행도에 반영되지 않습니다.',
  };
}
