import type { SkillDef } from '@/domain/skills';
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
          { action_id: 'use_skill', skill_id: 'fireball', targets: [2], enabled: true },
          { action_id: 'tame', enabled: false, reason: 'ON_COOLDOWN' },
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

describe('buildControls with discovered skills', () => {
  const skills = {
    defs: [{ id: 'fireball', name: '불꽃 구슬', kind: 'active', requirements: { max_mp: 30 } }],
    stats: { max_hp: 100, max_mp: 20, attack: 12, defense: 4, accuracy: 6, evasion: 3 },
  };
  const candidate = (enabled: boolean) =>
    frame({
      available_actions: [{ action_id: 'use_skill', skill_id: 'fireball', targets: [2], enabled }],
    });

  it('uses the catalog name and says which stat is short when the skill is off', () => {
    const [button] = buildControls(start, candidate(false), 1, skills);
    expect(button).toMatchObject({ label: '불꽃 구슬', enabled: false, hint: '최대 MP 30 필요' });
  });

  it('keeps the server verdict: an enabled skill stays enabled whatever the stats say', () => {
    const [button] = buildControls(start, candidate(true), 1, skills);
    expect(button).toMatchObject({ enabled: true, hint: null });
  });
});

describe('buildControls with many foes', () => {
  const units = [
    { id: 1, pos: [10, 10], hp: 10, mp: 20, state: 'idle', cd: [] },
    { id: 5, pos: [30, 10], hp: 10, mp: 0, state: 'idle', cd: [] },
    { id: 6, pos: [14, 10], hp: 10, mp: 0, state: 'idle', cd: [] },
    { id: 7, pos: [20, 10], hp: 10, mp: 0, state: 'idle', cd: [] },
  ] as BattleFrame['units'];
  const many = frame({
    units,
    available_actions: [
      { action_id: 'use_skill', skill_id: 'guard', enabled: true },
      { action_id: 'use_skill', skill_id: 'fireball', targets: [5, 6, 7], enabled: true },
      { action_id: 'tame', targets: [5, 7], enabled: true },
    ],
  });

  it('shows one button per skill, whatever the number of targets', () => {
    expect(buildControls(start, many, 1).map((b) => b.label)).toEqual([
      '방패 방어',
      '화염구',
      '포획',
    ]);
  });

  it('aims at the nearest usable foe; a skill without targets sends none', () => {
    const [guard, fireball, tame] = buildControls(start, many, 1);
    expect(guard!.draft).toEqual({ action_id: 'use_skill', skill_id: 'guard' });
    expect(fireball!.draft).toEqual({ action_id: 'use_skill', skill_id: 'fireball', target_id: 6 });
    expect(tame!.draft).toEqual({ action_id: 'tame', target_id: 7 });
  });
});

describe('buildControls: weapon techniques', () => {
  const defs: SkillDef[] = [
    { id: 'power_strike', name: '강타', kind: 'active', usable: false, requires_weapon: 'sword' },
  ];
  it('shows the missing weapon as the hint of a disabled skill', () => {
    const [b] = buildControls(
      start,
      frame({
        available_actions: [
          {
            action_id: 'use_skill',
            skill_id: 'power_strike',
            enabled: false,
            reason: 'SKILL_WEAPON_REQUIRED',
          },
        ],
      }),
      1,
      { defs, stats: {} as never },
    );
    expect(b).toMatchObject({ enabled: false, hint: '검이 필요해요', draft: null });
  });
});
