import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createHandlers } from '@/infrastructure/mocks/handlers';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { server } from '@/infrastructure/mocks/server';
import { createWrapper } from '@/test/queryWrapper';
import { ArmyPanel } from '@/ui/features/character/ArmyPanel';
import { TacticPanel } from '@/ui/features/character/TacticPanel';
import { PlayLog } from '@/ui/features/play-log/PlayLog';
import { useEventSink } from '@/ui/hooks/useEventLog';

function EventFeed({ world }: { world: MockWorld }) {
  const sink = useEventSink();
  return (
    <button type="button" onClick={() => world.events.forEach(sink)}>
      이벤트 수신
    </button>
  );
}

const wolf = (id: number, hp = 40) => ({ id, species: 'wolf', hp, max_hp: 40 });

/** Army of `slots` wolves (ids 1..), then `waiting` more captures that had to wait. */
function setup(slots: number, waiting: number) {
  const world = new MockWorld({ slotLimit: slots });
  for (let i = 1; i <= slots + waiting; i++) world.settleTamed([wolf(i)]);
  server.use(...createHandlers(world));
  const { Wrapper, queryClient } = createWrapper();
  render(
    <>
      <ArmyPanel />
      <TacticPanel />
      <PlayLog />
      <EventFeed world={world} />
    </>,
    { wrapper: Wrapper },
  );
  return { world, queryClient };
}

const pendingSection = () => screen.findByRole('region', { name: '보류 중인 포획 개체' });

describe('pending captures in the army panel', () => {
  it('shows nothing when no capture is waiting', async () => {
    setup(2, 0);
    await screen.findByRole('region', { name: '부대' });
    expect(screen.queryByRole('region', { name: '보류 중인 포획 개체' })).not.toBeInTheDocument();
  });

  it('replaces: pending → pick the army unit → server confirms → army updated', async () => {
    const user = userEvent.setup();
    const { world } = setup(1, 1);
    const [waiting] = world.snapshot().pending_tamed.units;
    const section = await pendingSection();
    expect(within(section).getByLabelText('보류 개수')).toHaveTextContent('1/3');
    // The army is full: the server offers replace, not enlist.
    expect(within(section).getByRole('button', { name: /^편입/ })).toBeDisabled();
    await user.click(within(section).getByRole('button', { name: /^교체/ }));
    const group = within(section).getByRole('group', { name: /교체 대상/ });
    await user.click(within(group).getByRole('button', { name: /방생/ }));

    await waitFor(() =>
      expect(screen.queryByRole('region', { name: '보류 중인 포획 개체' })).not.toBeInTheDocument(),
    );
    expect(world.snapshot().army.units.map((u) => u.id)).toEqual([waiting!.id]);
  });

  it('releases a pending capture only after confirming', async () => {
    const user = userEvent.setup();
    const { world } = setup(1, 1);
    const section = await pendingSection();
    await user.click(within(section).getByRole('button', { name: /^방생/ }));
    expect(world.snapshot().pending_tamed.units).toHaveLength(1); // nothing sent yet
    await user.click(screen.getByRole('button', { name: '방생 확인' }));
    await waitFor(() => expect(world.snapshot().pending_tamed.units).toEqual([]));
    expect(world.snapshot().army.units).toHaveLength(1);
  });

  it('enlists when the server offers enlist (room appeared after a release)', async () => {
    const user = userEvent.setup();
    const { world, queryClient } = setup(1, 1);
    await pendingSection();
    const [member] = world.snapshot().army.units;
    world.submit({
      action_id: 'release_unit',
      target_id: String(member!.id),
      expected_state_version: world.snapshot().state_version,
      idempotency_key: 'free-a-slot',
    });
    await queryClient.invalidateQueries({ queryKey: ['snapshot'] });
    const enlist = await screen.findByRole('button', { name: /^편입/ });
    await waitFor(() => expect(enlist).toBeEnabled());
    await user.click(enlist);
    await waitFor(() => expect(world.snapshot().pending_tamed.units).toEqual([]));
    expect(world.snapshot().army.units).toHaveLength(1);
  });

  it('sends no request from an action the server does not offer', async () => {
    const user = userEvent.setup();
    let posts = 0;
    setup(1, 1);
    server.use(
      http.post('/api/worlds/:id/actions', () => {
        posts += 1;
        return HttpResponse.json({});
      }),
    );
    const section = await pendingSection();
    await user.click(within(section).getByRole('button', { name: /^편입/ }));
    expect(posts).toBe(0);
  });

  it('shows the server reason when it answers SQUAD_FULL, state unchanged', async () => {
    const user = userEvent.setup();
    const { world, queryClient } = setup(1, 1);
    const section = await pendingSection();
    // Force the enlist button on while the server still says full: its answer is what counts.
    const real = world.snapshot();
    server.use(
      http.get('/api/worlds/:id/snapshot', () =>
        HttpResponse.json({ ...real, available_actions: ['enlist_unit', 'release_unit'] }),
      ),
      http.post('/api/worlds/:id/actions', () =>
        HttpResponse.json(
          {
            status: 'rejected',
            code: 'SQUAD_FULL',
            message: '지휘 슬롯이 가득 찼습니다.',
            state_version: real.state_version,
          },
          { status: 422 },
        ),
      ),
    );
    await queryClient.invalidateQueries({ queryKey: ['snapshot'] });
    await waitFor(async () => {
      const b = within(await pendingSection()).getByRole('button', { name: /^편입/ });
      expect(b).toBeEnabled();
    });
    await user.click(within(section).getByRole('button', { name: /^편입/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('지휘 슬롯이 가득 찼습니다.');
    expect(world.snapshot().pending_tamed.units).toHaveLength(1);
  });

  it('restores the waiting list from a fresh snapshot (reload)', async () => {
    setup(1, 2);
    const section = await pendingSection();
    expect(within(section).getAllByRole('listitem')).toHaveLength(2);
    expect(within(section).getByLabelText('보류 개수')).toHaveTextContent('2/3');
  });

  it('logs the pending and the auto-release events with their own chips', async () => {
    const user = userEvent.setup();
    setup(0, 4);
    await pendingSection();
    await user.click(screen.getByRole('button', { name: '이벤트 수신' }));
    const log = await screen.findByRole('log');
    const chips = within(log)
      .getAllByRole('listitem')
      .map((li) => li.firstElementChild?.textContent);
    expect(chips).toEqual(['보류', '보류', '보류', '보류', '자동 방생']);
    expect(log).toHaveTextContent('자동으로 방생했다');
  });
});

describe('tactic setting in the play column', () => {
  it('sets the tactic from the 전술 tab beside the log; the rail no longer offers it', async () => {
    const user = userEvent.setup();
    const { world } = setup(1, 0);
    const section = await screen.findByRole('region', { name: '전술' });
    expect(within(section).getByText('균형')).toBeInTheDocument();
    await user.click(within(section).getByRole('button', { name: '전술 설정' }));
    const group = within(section).getByRole('group', { name: '전술 프리셋' });
    await user.click(within(group).getByRole('button', { name: '공격 우선' }));
    await waitFor(() => expect(world.snapshot().tactic).toBe('attack'));
    await waitFor(() => expect(within(section).getByText('공격 우선')).toBeInTheDocument());
    expect(within(section).queryByRole('group', { name: '전술 프리셋' })).not.toBeInTheDocument();
  });
});
