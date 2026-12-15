import { render, screen, within } from '@testing-library/react';
import { battleGrowth } from '@/domain/battle';
import type { WorldEvent } from '@/domain/events';
import { isSpecialEvent } from '@/domain/specialEvents';
import { GrowthSummary } from '@/ui/features/battle/GrowthSummary';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { MOCK_UNIT_SKILLS } from '@/infrastructure/mocks/phase2/catalog';

/** A won battle: the world logs `battle_started`, then settles the tamed wolf (level 1 → 3). */
function wonBattle() {
  const world = new MockWorld();
  world.settleTamed([{ id: 40, species: 'wolf', hp: 40, max_hp: 40 }]);
  const startSeq = world.events.length;
  const started: WorldEvent = {
    seq: startSeq + 1000,
    state_version: 1,
    text: '전투가 시작되었다.',
    kind: 'battle_started',
    payload: {
      battle_id: 8,
      map: { width: 48, height: 32 },
      tick_ms: 200,
      max_ticks: 150,
      units: [],
    },
  };
  // Re-number so the growth events come after the start, as on the wire.
  const before = world.events.slice();
  world.growTamed(200);
  const growth = world.events
    .slice(before.length)
    .map((e, i) => ({ ...e, seq: started.seq + 1 + i }));
  return { world, events: [started, ...growth] as WorldEvent[] };
}

describe('battle growth summary', () => {
  it('merges the growth events after battle_started into one row per monster', () => {
    const { events } = wonBattle();
    const rows = battleGrowth(events, 8);
    expect(rows).toHaveLength(1);
    expect(rows[0]).toMatchObject({
      xp: { amount: 200, capped: false },
      levelUp: { from: 1, to: 3 },
      skills: ['pack_hunt'],
      bond: { delta: 2 },
    });
  });

  it('is empty for a battle that was never started in the log, and ignores earlier events', () => {
    const { events } = wonBattle();
    expect(battleGrowth(events.slice(1), 8)).toEqual([]);
    expect(battleGrowth(events, 99)).toEqual([]);
  });

  it('renders XP, level up, unlocked skill and bond lines', () => {
    const { world, events } = wonBattle();
    render(
      <GrowthSummary
        rows={battleGrowth(events, 8)}
        army={world.snapshot().army.units}
        unitSkills={MOCK_UNIT_SKILLS}
      />,
    );
    const card = screen.getByLabelText('몬스터 성장');
    expect(within(card).getByText('늑대')).toBeInTheDocument();
    expect(within(card).getByText('경험치 +200')).toBeInTheDocument();
    expect(within(card).getByText(/레벨 업! Lv 1 → Lv 3/)).toBeInTheDocument();
    expect(within(card).getByText('스킬 해금: 무리 사냥')).toBeInTheDocument();
    expect(within(card).getByText(/유대감 \+2/)).toBeInTheDocument();
  });

  it('explains a capped monster instead of an XP gain', () => {
    render(
      <GrowthSummary
        rows={[{ unitId: 9, xp: { amount: 0, capped: true }, skills: [] }]}
        army={[]}
      />,
    );
    expect(screen.getByText(/상한이라 경험치를 얻지 못함/)).toBeInTheDocument();
  });

  it('level up and skill unlock get the special card; XP and bond stay plain lines', () => {
    const { events } = wonBattle();
    const special = events.filter((e) => isSpecialEvent(e)).map((e) => e.kind);
    expect(special).toEqual(['unit_level_up', 'unit_skill_unlocked']);
  });
});
