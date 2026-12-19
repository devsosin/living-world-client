import type { MapPoint } from '@/domain/map';
import { placePlayer } from '@/domain/mapPosition';
import { sampleAt } from '@/domain/path';
import type { NearbyPlayer } from '@/domain/party';
import type { Bearing, Nearby, NearbyEntry } from '@/domain/nearby';
import { MOCK_SIGN_ENTRY } from './discovery';
import { MOCK_MAP } from './seed';
import type { Ctx } from './worldState';

/** Mock stand-in for the server's roaming entities: deterministic circular wandering, no dice. */

/** Mock stand-in for the server's other-player and "조우 중" facts; empty unless a dev shortcut fills it. */
export interface MockCrowd {
  /** Roamer ids another player's fight holds (`NearbyEntry.engaged`). */
  engaged: string[];
  /** Non-party players standing at a point; the snapshot shows them coarsely (D-191). */
  strangers: { name: string; job: string; point: MapPoint }[];
}

/** Effective radius R of the mock (km); 1 map unit = 1 km. */
export const NEARBY_RADIUS_KM = 3.5;
const NEAR_KM = 2;
const SIGN_KM = 4.5;
/** Trend is read over the next game 10 minutes. */
const TREND_SECONDS = 600;

interface Roamer {
  id: string;
  kind: string;
  /** Name when near; far entries only show `farLabel`. */
  label: string;
  farLabel: string;
  size?: string;
  attitude: string;
  anchor: MapPoint;
  /** Wander radius (km) and period (game seconds); 0 = stands still. */
  radius: number;
  period: number;
  phase: number;
  /** A near monster group holding a notable individual (D-045 B); the server marks near groups only. */
  notable?: boolean;
}

const ROAMERS: Roamer[] = [
  {
    id: 'rm_1',
    kind: 'monster_group',
    label: '고블린 무리',
    farLabel: '무리',
    size: 'few',
    attitude: 'hostile',
    anchor: { x: 31, y: 68 },
    radius: 1.5,
    period: 14400,
    phase: 0,
    notable: true,
  },
  {
    id: 'rm_2',
    kind: 'traveller',
    label: '행상인',
    farLabel: '사람',
    size: 'one',
    attitude: 'neutral',
    anchor: { x: 28, y: 73 },
    radius: 2,
    period: 21600,
    phase: 2,
  },
  {
    id: 'rm_3',
    kind: 'caravan',
    label: '상단 마차',
    farLabel: '행렬',
    size: 'many',
    attitude: 'neutral',
    anchor: { x: 33, y: 72 },
    radius: 2.5,
    period: 28800,
    phase: 1,
  },
  {
    id: 'rm_4',
    kind: 'patrol',
    label: '왕국 순찰대',
    farLabel: '무리',
    size: 'few',
    attitude: 'friendly',
    anchor: { x: 27, y: 68 },
    radius: 1.5,
    period: 10800,
    phase: 4,
  },
  {
    id: 'rm_5',
    kind: 'sign',
    label: '발자국',
    farLabel: '발자국',
    attitude: 'unknown',
    anchor: { x: 31, y: 66 },
    radius: 0,
    period: 1,
    phase: 0,
  },
];

const roamerPoint = (r: Roamer, t: number): MapPoint => {
  const a = (2 * Math.PI * t) / r.period + r.phase;
  return { x: r.anchor.x + r.radius * Math.cos(a), y: r.anchor.y + r.radius * Math.sin(a) };
};

const dist = (a: MapPoint, b: MapPoint) => Math.hypot(a.x - b.x, a.y - b.y);

const SECTORS: Bearing[] = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'];

/** Map y grows downward, so north is -y. */
export function bearingOf(from: MapPoint, to: MapPoint): Bearing {
  const deg = (Math.atan2(to.x - from.x, from.y - to.y) * 180) / Math.PI;
  return SECTORS[Math.round(((deg + 360) % 360) / 45) % 8]!;
}

const roundTo = (v: number, step: number) => Math.round(v / step) * step;

function trendOf(r: Roamer, me: MapPoint, t: number): NearbyEntry['trend'] {
  const delta = dist(me, roamerPoint(r, t + TREND_SECONDS)) - dist(me, roamerPoint(r, t));
  if (Math.abs(delta) < 0.1) return 'steady';
  return delta < 0 ? 'approaching' : 'receding';
}

/** Where the target of a nearby id is right now (roamer or landmark), or null when not visible. */
function targetPoint(id: string, t: number): MapPoint | null {
  const roamer = ROAMERS.find((r) => r.id === id);
  if (roamer) return roamerPoint(roamer, t);
  const loc = MOCK_MAP.locations.find((l) => `loc_${l.id}` === id);
  return loc ? loc.point : null;
}

/** The list the server would send now: coarse tiers, 0.5/1 km rounding, no coordinates. */
export function nearbyAt({ state, gameSeconds }: Ctx): Nearby {
  const t = gameSeconds();
  const m = state.movement;
  const me = m
    ? sampleAt(m.path, t - m.started_at_seconds)
    : placePlayer(MOCK_MAP, state.character.position, t)?.point;
  const entries: NearbyEntry[] = [];
  if (me) {
    for (const r of ROAMERS) {
      const p = roamerPoint(r, t);
      const d = dist(me, p);
      const isSign = r.kind === 'sign';
      if (d > (isSign ? SIGN_KM : NEARBY_RADIUS_KM)) continue;
      const tier = isSign ? 'sign' : d <= NEAR_KM ? 'near' : 'far';
      entries.push({
        id: r.id,
        kind: r.kind,
        tier,
        label: tier === 'near' || isSign ? r.label : r.farLabel,
        ...(r.size && !isSign ? { size: r.size } : {}),
        attitude: tier === 'near' || r.attitude !== 'hostile' ? r.attitude : 'unknown',
        bearing: bearingOf(me, p),
        distance_km: roundTo(d, tier === 'near' ? 0.5 : 1),
        ...(isSign ? {} : { trend: trendOf(r, me, t) }),
        ...(!isSign && r.attitude === 'hostile' && tier === 'near' && d <= 0.5
          ? { engageable: true }
          : {}),
        ...(state.crowd.engaged.includes(r.id) ? { engaged: true } : {}),
        ...(r.notable && tier === 'near' && r.kind === 'monster_group' ? { notable: true } : {}),
      });
    }
    if (state.discovery.signRevealed) entries.push({ ...MOCK_SIGN_ENTRY });
    for (const l of MOCK_MAP.locations) {
      const d = dist(me, l.point);
      if (d < 0.5 || d > NEARBY_RADIUS_KM) continue;
      entries.push({
        id: `loc_${l.id}`,
        kind: 'landmark',
        tier: d <= NEAR_KM ? 'near' : 'far',
        label: l.name,
        attitude: 'neutral',
        bearing: bearingOf(me, l.point),
        distance_km: roundTo(d, d <= NEAR_KM ? 0.5 : 1),
        location_id: l.id,
      });
    }
  }
  const order = { near: 0, far: 1, sign: 2 } as Record<string, number>;
  entries.sort((a, b) => order[a.tier]! - order[b.tier]! || a.distance_km - b.distance_km);
  return { radius_km: NEARBY_RADIUS_KM, entries, as_of_seconds: t };
}

/** Server-side gate: the candidate is offered when nothing else is going on and something is visible. */
export const canApproach = (ctx: Ctx): boolean =>
  !ctx.state.movement && !ctx.state.encounter && nearbyAt(ctx).entries.length > 0;

export { targetPoint as nearbyTargetPoint, ROAMERS as MOCK_ROAMERS, roamerPoint, dist };

/** True when another player's fight holds this id (the server answers approach with `ENCOUNTER_LOCKED`). */
export const isEngaged = ({ state }: Ctx, id: string): boolean => state.crowd.engaged.includes(id);

/** `players` entries of the strangers inside the perception radius: name, job, bearing and rounded distance, no point. */
export function strangersView(ctx: Ctx): NearbyPlayer[] {
  const { state, gameSeconds } = ctx;
  if (state.crowd.strangers.length === 0) return [];
  const t = gameSeconds();
  const me = state.movement
    ? sampleAt(state.movement.path, t - state.movement.started_at_seconds)
    : placePlayer(MOCK_MAP, state.character.position, t)?.point;
  if (!me) return [];
  return state.crowd.strangers
    .map((s) => ({ s, d: dist(me, s.point) }))
    .filter(({ d }) => d <= NEARBY_RADIUS_KM)
    .sort((a, b) => a.d - b.d || a.s.name.localeCompare(b.s.name))
    .map(({ s, d }) => ({
      visibility: 'nearby',
      name: s.name,
      job: s.job,
      bearing: bearingOf(me, s.point),
      distance_km: roundTo(d, d <= NEAR_KM ? 0.5 : 1),
    }));
}
