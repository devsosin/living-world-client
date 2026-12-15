import { act, render, screen } from '@testing-library/react';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import type { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { createWrapper } from '@/test/queryWrapper';
import type { WorldEvent } from '@/domain/events';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { DiscoveryToast } from '@/ui/features/play-log/DiscoveryToast';
import { EVENT_LOG_KEY } from '@/ui/hooks/useEventLog';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';
import { splitSkillCards, skillCards } from '@/domain/skillView';

function setup(world: MockWorld) {
  const { Wrapper, queryClient } = createWrapper();
  queryClient.setQueryData(SNAPSHOT_KEY, { ...world.snapshot(), seq: 10 });
  queryClient.setQueryData(EVENT_LOG_KEY, []);
  render(
    <>
      <DiscoveryToast />
      <PlayLog />
    </>,
    { wrapper: Wrapper },
  );
  return (event: WorldEvent) =>
    act(() => {
      queryClient.setQueryData(EVENT_LOG_KEY, (log: WorldEvent[] = []) => [...log, event]);
    });
}

describe('skill seen / learned feedback (CLT-110)', () => {
  beforeEach(() => mockWorld.reset());

  it('toasts a sighting with the skill name from the catalog', async () => {
    const world = mockWorld;
    world.seeSkill('guard');
    const events = world.events;
    const seen = events.at(-1)!;
    expect(seen.kind).toBe('skill_seen');
    const send = setup(world);
    send({ ...seen, seq: 11 });
    expect(await screen.findByText('새 기술을 목격했다: 방어')).toBeInTheDocument();
  });

  it('shows a learning moment and moves the skill into the usable list', async () => {
    const world = mockWorld;
    world.seeSkill('guard');
    let split = splitSkillCards(skillCards(world.snapshot().character, world.snapshot().catalog));
    expect(split.seen.map((c) => c.def.id)).toEqual(['guard']);
    expect(split.seen[0]!.def.hint).toBeTruthy();
    world.learnSkill('guard');
    const learned = world.events.at(-1)!;
    expect(learned.kind).toBe('skill_learned');
    const send = setup(world);
    send({ ...learned, seq: 11 });
    expect(await screen.findByText('깨달음 — 방어를 익혔다')).toBeInTheDocument();
    split = splitSkillCards(skillCards(world.snapshot().character, world.snapshot().catalog));
    expect(split.learned.map((c) => c.def.id)).toEqual(['guard']);
    expect(split.seen).toEqual([]);
    expect(world.snapshot().catalog?.skills[0]).not.toHaveProperty('hint');
  });
});
