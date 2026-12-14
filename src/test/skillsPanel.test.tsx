import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createHandlers } from '@/infrastructure/mocks/handlers';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { server } from '@/infrastructure/mocks/server';
import { createWrapper } from '@/test/queryWrapper';
import { CharacterPanel } from '@/ui/features/character/CharacterPanel';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { DiscoveryToast } from '@/ui/features/play-log/DiscoveryToast';
import { useEventSink } from '@/ui/hooks/useEventLog';

function Feed({ world }: { world: MockWorld }) {
  const sink = useEventSink();
  return (
    <button type="button" onClick={() => world.events.forEach(sink)}>
      이벤트 수신
    </button>
  );
}

function setup(world = new MockWorld()) {
  server.use(...createHandlers(world));
  const { Wrapper, queryClient } = createWrapper();
  render(
    <>
      <CharacterPanel />
      <PlayLog />
      <DiscoveryToast />
      <Feed world={world} />
    </>,
    { wrapper: Wrapper },
  );
  return { world, queryClient };
}

describe('skills screen', () => {
  it('is empty before anything is discovered: no cards, no placeholders, no hints', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole('tab', { name: '스킬' }));
    const panel = screen.getByRole('region', { name: '스킬' });
    expect(within(panel).queryAllByRole('listitem')).toHaveLength(0);
    expect(panel).toHaveTextContent('아직 익힌 기술이 없다');
    expect(panel).not.toHaveTextContent('?');
  });

  it('after the discovery event a card appears with a vague bar and no numbers on it', async () => {
    const user = userEvent.setup();
    const { world, queryClient } = setup();
    await user.click(await screen.findByRole('tab', { name: '스킬' }));
    world.discoverSkill('guard');
    world.trainSkill('guard');
    await queryClient.invalidateQueries({ queryKey: ['snapshot'] });
    await user.click(screen.getByRole('button', { name: '이벤트 수신' }));
    const panel = screen.getByRole('region', { name: '스킬' });
    const card = await within(panel).findByRole('heading', { name: '방어' });
    expect(card).toBeInTheDocument();
    expect(within(panel).getByText(/숙련 1/)).toBeInTheDocument();
    const bar = within(panel).getByRole('img', { name: /방어 숙련/ });
    expect(bar.querySelectorAll('[data-filled="true"]')).toHaveLength(1);
    expect(bar.textContent).toBe('');
    // defense 7 + 0 equipment vs requirement 5 → fine
    expect(panel).toHaveTextContent('방어 5');
    // the discovery shows as a highlight card first, then folds into the log line
    const banner = await screen.findByRole('status');
    expect(banner).toHaveTextContent('방어의 감을 얻었다.');
    await user.click(within(banner).getByRole('button'));
    await waitFor(() => expect(screen.getByRole('log')).toHaveTextContent('스킬 발견'));
  });

  it('highlights an unmet stat requirement', async () => {
    const user = userEvent.setup();
    const world = new MockWorld();
    world.discoverSkill('guard');
    setup(world);
    server.use(
      http.get('/api/worlds/:worldId/snapshot', () => {
        const snap = world.snapshot();
        const weak = { ...snap.character.stats, defense: 3 };
        return HttpResponse.json({
          ...snap,
          character: { ...snap.character, stats: weak, effective_stats: weak },
        });
      }),
    );
    await user.click(await screen.findByRole('tab', { name: '스킬' }));
    expect(await screen.findByText(/방어 5\s*필요/)).toBeInTheDocument();
  });
});
