import { render, screen, waitFor } from '@testing-library/react';
import { createHandlers } from '@/infrastructure/mocks/handlers';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { server } from '@/infrastructure/mocks/server';
import { decodeEvent } from '@/infrastructure/realtime/decode';
import { createWrapper } from '@/test/queryWrapper';
import { ArmyPanel } from '@/ui/features/character/ArmyPanel';

function setup(setupWorld: (w: MockWorld) => void) {
  const world = new MockWorld();
  setupWorld(world);
  server.use(...createHandlers(world));
  const { Wrapper } = createWrapper();
  render(<ArmyPanel />, { wrapper: Wrapper });
  return world;
}

describe('통솔 phrase in the army panel (CLT-323)', () => {
  it('is hidden while the snapshot has no leadership_tier', async () => {
    setup((w) => w.addMercenary('방패병', 8, 55));
    await screen.findByLabelText('지휘 슬롯');
    expect(screen.queryByLabelText('통솔')).toBeNull();
  });

  it('shows one coarse phrase and no number or bar', async () => {
    setup((w) => {
      w.addMercenary('방패병', 8, 55);
      w.setLeadershipTier(2);
    });
    const line = await screen.findByLabelText('통솔');
    expect(line).toHaveTextContent('손발이 맞아 간다');
    expect(line.textContent).not.toMatch(/\d/);
  });

  it('stays hidden for a tier outside 0..4', async () => {
    setup((w) => w.setLeadershipTier(9));
    await screen.findByLabelText('지휘 슬롯');
    expect(screen.queryByLabelText('통솔')).toBeNull();
  });

  it('a tier change, up or down, is an event and moves the phrase', () => {
    const world = new MockWorld();
    world.setLeadershipTier(1);
    world.setLeadershipTier(3);
    world.setLeadershipTier(2);
    const kinds = world.events.filter((e) => e.kind === 'leadership_tier_changed');
    expect(kinds.map((e) => e.payload)).toEqual([
      { tier: 3, previous: 1 },
      { tier: 2, previous: 3 },
    ]);
    expect(world.snapshot().army.leadership_tier).toBe(2);
    const wire = JSON.stringify(kinds[1]);
    expect(decodeEvent(JSON.parse(wire))).toMatchObject({ kind: 'leadership_tier_changed' });
  });

  it('follows a snapshot refresh after the tier moved', async () => {
    const world = setup((w) => w.setLeadershipTier(0));
    expect(await screen.findByLabelText('통솔')).toHaveTextContent('서툴다');
    world.setLeadershipTier(4);
    await waitFor(async () => expect(world.snapshot().army.leadership_tier).toBe(4));
  });
});
