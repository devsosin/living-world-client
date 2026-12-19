import type { MockResponse } from './idempotency';
import { placePlayer } from '@/domain/mapPosition';
import { sampleAt } from '@/domain/path';
import { MOCK_MAP } from './seed';
import { accept, confirm, reject, type Ctx } from './worldState';
import { isIncidentActive, type WarReport } from '@/domain/world';

/** Mock stand-in for the server's world simulation (event progress, war reports, territory). */

/** `contribute_event`: adds to an active event; reaching 1.0 resolves it. */
export function contributeEvent(
  ctx: Ctx,
  targetId: string | undefined,
  amount: number | undefined,
): MockResponse {
  const { state } = ctx;
  const incident = state.world.events.find((e) => e.id === targetId);
  if (!incident) return reject(state, 'TARGET_NOT_FOUND', '사건을 찾을 수 없습니다.');
  if (!isIncidentActive(incident)) {
    return reject(state, 'EVENT_NOT_ACTIVE', '진행 중인 사건이 아니다');
  }
  if (!Number.isInteger(amount) || (amount ?? 0) <= 0) {
    return reject(state, 'INVALID_ACTION', '기여량이 올바르지 않습니다.');
  }
  incident.progress = Math.min(1, incident.progress + amount! / 100);
  incident.my_contribution = { amount: (incident.my_contribution?.amount ?? 0) + amount! };
  if (incident.progress >= 1) {
    incident.state = 'resolved';
    confirm(
      state,
      {
        kind: 'world_event_resolved',
        payload: { event: structuredClone(incident), outcome: 'success' },
      },
      `${incident.title}이(가) 해결되었다.`,
    );
  } else {
    confirm(
      state,
      { kind: 'world_event_updated', payload: { event: structuredClone(incident) } },
      `${incident.title}: 지원이 이어지고 있다.`,
    );
  }
  return accept(state, null, 0);
}

/** Skirmish reach of the mock war (km) around its front point. */
const REACH_KM = 0.5;

/**
 * `join_skirmish` (server #561): refused when the war is unknown (`TARGET_NOT_FOUND`), the player stands outside the
 * range (`INVALID_ACTION`) or no slot is left (`ENCOUNTER_LOCKED`); otherwise one slot is taken. The mock plays no
 * fight: the battle itself is `window.__mock.startBattle()`.
 */
export function joinSkirmish(ctx: Ctx, targetId: string | undefined): MockResponse {
  const { state, gameSeconds } = ctx;
  const war = state.world.wars?.find((w) => w.event_id === targetId);
  if (!war?.site) return reject(state, 'TARGET_NOT_FOUND', '그런 전쟁은 없다');
  const t = gameSeconds();
  const me = state.movement
    ? sampleAt(state.movement.path, t - state.movement.started_at_seconds)
    : placePlayer(MOCK_MAP, state.character.position, t)?.point;
  if (!me || Math.hypot(me.x - war.site.front_point.x, me.y - war.site.front_point.y) > REACH_KM)
    return reject(state, 'INVALID_ACTION', '접전지에서 너무 멀다');
  if (war.slots_left <= 0) return reject(state, 'ENCOUNTER_LOCKED', '접전 중: 자리가 없다');
  war.slots_left -= 1;
  state.specials = state.specials.filter((a) => a.target_id !== targetId);
  confirm(
    state,
    { kind: 'narration', payload: { trigger: 'skirmish', text: '접전지로 나선다.' } },
    '접전지로 나선다.',
  );
  return accept(state, null, 0);
}

/**
 * Dev/test shortcut for the world simulation, one step per call: start the proposed event →
 * war report (ongoing) → war report (ended) + territory change. Returns false when finished.
 */
export function advanceWorld(ctx: Ctx): boolean {
  const { state } = ctx;
  const proposed = state.world.events.find((e) => e.state === 'proposed');
  if (proposed) {
    proposed.state = 'active';
    confirm(
      state,
      { kind: 'world_event_started', payload: { event: structuredClone(proposed) } },
      `${proposed.title}이(가) 시작되었다.`,
    );
    return true;
  }
  const war = state.warPhase;
  if (war === 0) {
    state.warPhase = 1;
    confirm(
      state,
      { kind: 'war_report', payload: WAR_REPORTS.ongoing },
      '국경전 2단계: 전선이 협곡 쪽으로 밀렸다.',
    );
    return true;
  }
  if (war === 1) {
    state.warPhase = 2;
    confirm(
      state,
      { kind: 'war_report', payload: WAR_REPORTS.ended },
      '국경전이 끝났다. 왕국이 협곡을 점령했다.',
    );
    const territory = state.world.territories.find((t) => t.region_id === 'gray_borderlands');
    if (territory) {
      const from = territory.controller;
      territory.controller = 'arden_kingdom';
      territory.contested = false;
      confirm(
        state,
        {
          kind: 'territory_changed',
          payload: { region_id: territory.region_id, from, to: 'arden_kingdom', cause: 'evt_3' },
        },
        '회색 협곡 지대의 통제권이 붉은엄니 부족에서 아르덴 왕국으로 넘어갔다.',
      );
    }
    return true;
  }
  return false;
}

const WAR_REPORTS: Record<'ongoing' | 'ended', WarReport> = {
  ongoing: {
    event_id: 'evt_3',
    phase: 2,
    sides: [
      { faction: 'arden_kingdom', troops: 540, morale: 70, losses: 60 },
      { faction: 'redfang_orcs', troops: 350, morale: 55, losses: 50 },
    ],
    front: 0.6,
    status: 'ongoing',
  },
  ended: {
    event_id: 'evt_3',
    phase: 4,
    sides: [
      { faction: 'arden_kingdom', troops: 480, morale: 65, losses: 120 },
      { faction: 'redfang_orcs', troops: 210, morale: 20, losses: 190 },
    ],
    front: 1,
    status: 'ended',
    outcome: 'occupied',
  },
};
