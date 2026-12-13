import type { MapPoint } from '@/domain/map';
import type { Movement } from '@/domain/movement';
import { sampleAt } from '@/domain/path';
import { dist, MOCK_ROAMERS, roamerPoint } from './nearbyWorld';
import { MOCK_MAP } from './seed';
import { narrate, type WorldState } from './worldState';

/** Mock stand-in for the server's travel narration: grounded lines, each kind at most once per move. */

const LANDMARK_KM = 1;
const SIGN_AHEAD_KM = 3;

export interface TravelCheck {
  state: WorldState;
  movement: Movement;
  /** Game second of this 10-minute check. */
  t: number;
  point: MapPoint;
  /** Terrain speed class here and at the previous check (forest = slow). */
  slow: boolean;
  wasSlow: boolean;
}

/** One check of a point move; may emit `narration` events (no `state_version` bump). */
export function narrateTravel({ state, movement: m, t, point, slow, wasSlow }: TravelCheck): void {
  const once = (key: string, say: () => void) => {
    if (state.narrated.has(key)) return;
    state.narrated.add(key);
    say();
  };
  if (slow !== wasSlow) {
    narrate(state, {
      trigger: 'terrain_change',
      terrain: slow ? 'forest' : 'plain',
      text: slow ? '길이 숲으로 접어들었다.' : '숲을 벗어나 길이 트였다.',
    });
  }
  const elapsed = t - m.started_at_seconds;
  const total = m.arrives_at_seconds - m.started_at_seconds;
  if (elapsed * 2 >= total) {
    once('progress', () => {
      const end = sampleAt(m.path, total);
      narrate(state, {
        trigger: 'progress',
        remaining_km: Math.round(dist(point, end)),
        text: `절반쯤 왔다. 남은 길은 약 ${Math.round(dist(point, end))}km 다.`,
      });
    });
  }
  for (const l of MOCK_MAP.locations) {
    if (dist(point, l.point) > LANDMARK_KM || dist(m.path.points[0]!, l.point) < LANDMARK_KM) {
      continue;
    }
    once(`landmark_${l.id}`, () =>
      narrate(state, {
        trigger: 'landmark_passed',
        location_id: l.id,
        text: `${l.name} 곁을 지났다.`,
      }),
    );
  }
  const sign = MOCK_ROAMERS.find((r) => r.kind === 'sign');
  if (sign && dist(point, roamerPoint(sign, t)) <= SIGN_AHEAD_KM) {
    once('sign_ahead', () =>
      narrate(state, { trigger: 'sign_ahead', text: '앞쪽 길에 발자국이 보인다.' }),
    );
  }
}
