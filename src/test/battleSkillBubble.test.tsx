import { render, screen } from '@testing-library/react';
import {
  MAX_SKILL_BUBBLES,
  skillBubbles,
  skillLabeler,
  type BattleFrame,
  type BattleStartInfo,
} from '@/domain/battle';
import { SkillLabelContext } from '@/ui/hooks/skillLabelContext';
import started from '@/infrastructure/mocks/battle/fixtures/battle_started_with_tamed_growth_event.json';
import skillFrame from '@/infrastructure/mocks/battle/fixtures/battle_frame_unit_skill_used.json';
import { decodeFrame } from '@/infrastructure/realtime/decodeBattle';
import { SkillBubbleFx } from '@/ui/features/battle/SkillBubbleFx';
import { buildBattleView } from '@/ui/features/battle/fieldView';

const start = started.payload as unknown as BattleStartInfo;
const frame = decodeFrame(skillFrame) as BattleFrame;
const timing = { history: [], tickMs: 200 };

describe('skill bubble (CLT-73)', () => {
  it('the view lists the skill the server reported over its user, and drops it when it is old', () => {
    const view = buildBattleView(start, null, frame, 1, [], undefined, timing);
    expect(view.skills).toMatchObject([{ unit: 9, skill: 'pack_hunt' }]);
    expect(skillBubbles([], frame, frame.tick + 20, 200)).toEqual([]);
  });

  it('draws the skill name in a bubble', () => {
    const [bubble] = buildBattleView(start, null, frame, 1, [], undefined, timing).skills;
    render(
      <svg>
        <SkillBubbleFx bubble={bubble!} at={[10, 8]} />
      </svg>,
    );
    expect(screen.getByTestId('skill-bubble')).toHaveTextContent(/\S/);
  });

  it('carries the cooldown ticks for the unit label', () => {
    const view = buildBattleView(start, null, frame, 1, [], undefined, timing);
    expect(view.units.find((u) => u.id === 9)?.cooldownTicks).toBe(50);
  });
});

describe('skill bubble names and cap', () => {
  const bubble = {
    key: 'k',
    unit: 9,
    skill: 'pack_hunt',
    pos: [10, 8] as [number, number],
    elapsedMs: 0,
  };

  it('uses the name the catalog gives (unit skills too), not "알 수 없는 스킬"', () => {
    const label = skillLabeler({ unit_skills: [{ id: 'pack_hunt', name: '무리 사냥' }] });
    render(
      <SkillLabelContext value={label}>
        <svg>
          <SkillBubbleFx bubble={bubble} at={[10, 8]} />
        </svg>
      </SkillLabelContext>,
    );
    expect(screen.getByTestId('skill-bubble')).toHaveTextContent('무리 사냥');
  });

  it('a skill nobody named reads 처음 보는 기술', () => {
    render(
      <svg>
        <SkillBubbleFx bubble={bubble} at={[10, 8]} />
      </svg>,
    );
    const text = screen.getByTestId('skill-bubble').textContent;
    expect(text).toBe('처음 보는 기술');
    expect(text).not.toContain('알 수 없는');
  });

  it('a 200 v 200 view keeps at most the capped bubbles, the player first', () => {
    const big: BattleStartInfo = {
      ...start,
      units: Array.from({ length: 400 }, (_, i) => ({
        id: i + 1,
        side: i < 200 ? ('allied' as const) : ('hostile' as const),
        is_player: i === 0,
        max_hp: 10,
        max_mp: 0,
      })),
    };
    const f: BattleFrame = {
      battle_id: 1,
      tick: 5,
      units: big.units.map((u) => ({
        id: u.id,
        pos: [u.id % 20, Math.floor(u.id / 20)] as [number, number],
        hp: 10,
        mp: 0,
        cd: [],
        state: 'idle' as const,
      })),
      events: big.units.map((u) => ({
        type: 'unit_skill_used' as const,
        unit: u.id,
        skill: 'pack_hunt',
        tick: 5,
      })),
    };
    const view = buildBattleView(big, null, f, 1, [], undefined, { history: [], tickMs: 200 });
    expect(view.skills.length).toBeLessThanOrEqual(MAX_SKILL_BUBBLES);
    expect(view.skills.some((b) => b.unit === 1)).toBe(true);
    expect(view.skills.every((b) => b.unit <= 200)).toBe(true);
  });
});
