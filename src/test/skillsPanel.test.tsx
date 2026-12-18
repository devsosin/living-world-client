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
    // Only the starting weapon's proficiency (a passive entry); no discovered-skill cards.
    expect(
      within(panel)
        .queryAllByRole('listitem')
        .map((li) => li.getAttribute('aria-label')),
    ).toEqual(['검 숙련', '걷기', '맷집']);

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

describe('weapon proficiency in the skills list (D-038)', () => {
  it('is a passive entry with the server phrase only: no bar, no step number, no percent', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole('tab', { name: '스킬' }));
    const entry = await screen.findByRole('listitem', { name: '검 숙련' });
    expect(within(entry).getByText('아직 손에 설다')).toBeInTheDocument();
    expect(within(entry).queryByRole('meter')).toBeNull();
    expect(entry.textContent).not.toMatch(/\d/);
  });

  it('lists 단련 (walking, toughness) as coarse phrases without numbers or bars', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole('tab', { name: '스킬' }));
    const section = await screen.findByRole('region', { name: '단련' });
    const walking = within(section).getByRole('listitem', { name: '걷기' });
    expect(walking).toHaveTextContent('걸음이 가벼워지고 있다');
    expect(within(section).getByRole('listitem', { name: '맷집' })).toHaveTextContent(
      '맞는 데 아직 서툴다',
    );
    expect(section.textContent).not.toMatch(/\d/);
    expect(within(section).queryByRole('meter')).toBeNull();
  });
});

describe('skills screen: discovered-only skills (D-068)', () => {
  it('lists a discovered-only skill apart as not usable, with no mastery bar or requirements', async () => {
    const user = userEvent.setup();
    const world = new MockWorld();
    const real = world.snapshot.bind(world);
    world.snapshot = () => {
      const snap = real();
      snap.catalog = {
        ...snap.catalog!,
        skills: [
          { id: 'guard', name: '방어', kind: 'active', requirements: { defense: 5 } },
          {
            id: 'bite',
            name: '물어뜯기',
            kind: 'active',
            learned: false,
            requirements: { attack: 3 },
          },
        ],
      };
      return snap;
    };
    setup(world);
    await user.click(await screen.findByRole('tab', { name: '스킬' }));
    const usable = await screen.findByRole('list', { name: '스킬 목록' });
    expect(within(usable).getByText('방어')).toBeInTheDocument();
    expect(within(usable).queryByText('물어뜯기')).not.toBeInTheDocument();
    const seen = screen.getByRole('list', { name: '본 적 있는 기술 목록' });
    expect(within(seen).getByText('물어뜯기')).toBeInTheDocument();
    expect(within(seen).getByText(/익혀야 쓸 수 있다/)).toBeInTheDocument();
    expect(within(seen).queryByRole('img')).not.toBeInTheDocument();
    expect(within(seen).queryByText(/요건/)).not.toBeInTheDocument();
  });
});
