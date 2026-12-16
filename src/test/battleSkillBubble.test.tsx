import { render, screen } from '@testing-library/react';
import { skillBubbles, type BattleFrame, type BattleStartInfo } from '@/domain/battle';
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
