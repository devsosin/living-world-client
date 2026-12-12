import type { BattleFrame } from '@/domain/battle';
import { buildControls } from './controls';

const start = {
  battle_id: 7,
  map: { width: 24, height: 16 },
  tick_ms: 200,
  max_ticks: 150,
  units: [],
};
const frame = (extra: Partial<BattleFrame>): BattleFrame => ({
  battle_id: 7,
  tick: 3,
  units: [
    { id: 1, pos: [1, 1], hp: 10, mp: 20, state: 'idle', cd: [{ skill: 'tame', ticks: 10 }] },
  ],
  events: [],
  ...extra,
});

describe('buildControls', () => {
  it('has no buttons and no enabled input when the server sent no candidates', () => {
    expect(buildControls(start, frame({}), 1)).toEqual([]);
  });

  it('takes enabled and the reason from the server, and the cooldown from the frame', () => {
    const buttons = buildControls(
      start,
      frame({
        available_actions: [
          { action_id: 'use_skill', skill_id: 'fireball', target_id: 2, enabled: true },
          { action_id: 'tame', target_id: 2, enabled: false, reason: 'ON_COOLDOWN' },
        ],
      }),
      1,
    );
    expect(buttons[0]).toMatchObject({
      label: '화염구',
      enabled: true,
      hint: null,
      draft: { action_id: 'use_skill', skill_id: 'fireball', target_id: 2 },
    });
    expect(buttons[1]).toMatchObject({
      label: '포획',
      enabled: false,
      hint: '재사용 대기 중',
      cooldownSeconds: 2,
      draft: null,
    });
  });
});
