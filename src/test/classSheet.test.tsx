import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { createHandlers } from '@/infrastructure/mocks/handlers';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { server } from '@/infrastructure/mocks/server';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { CharacterPanel } from '@/ui/features/character/CharacterPanel';

function setup(world: MockWorld) {
  server.use(...createHandlers(world));
  const { Wrapper, queryClient } = createWrapper();
  render(<CharacterPanel />, { wrapper: Wrapper });
  return queryClient;
}

describe('starting weapon choice', () => {
  it('is not shown to a character who already chose', async () => {
    setup(new MockWorld());
    await screen.findByRole('region', { name: '캐릭터' });
    expect(screen.queryByRole('region', { name: '시작 무기 선택' })).not.toBeInTheDocument();
  });

  it('folds into one line on the 능력 tab so the stat points stay on the first screen (CLT-299)', async () => {
    const user = userEvent.setup();
    uiStore.setState({ sheetTab: 'stats' });
    setup(new MockWorld({ scenario: 'fresh' }));
    const card = await screen.findByRole('region', { name: '시작 무기 선택' });
    expect(within(card).getAllByRole('button')).toHaveLength(1);
    expect(within(card).queryByText('사냥 활')).toBeNull();
    await user.click(within(card).getByRole('button', { name: '펼치기' }));
    expect(within(card).getByText('사냥 활')).toBeInTheDocument();
    uiStore.setState({ sheetTab: 'status' });
  });

  it('offers four weapons without any class guidance and keeps the job after choosing', async () => {
    const user = userEvent.setup();
    const world = new MockWorld({ scenario: 'fresh' });
    setup(world);
    const card = await screen.findByRole('region', { name: '시작 무기 선택' });
    const cards = within(card).getAllByRole('button', { pressed: false });
    expect(cards).toHaveLength(4);
    expect(within(card).getByText('사냥 활')).toBeInTheDocument();
    expect(card).toHaveTextContent('지금까지의 레벨·장비·스킬은 그대로 유지된다');
    for (const job of ['전사', '마법사', '정찰자', '사수', '상인']) {
      expect(card).not.toHaveTextContent(job);
    }
    const confirm = within(card).getByRole('button', { name: '무기를 고르세요' });
    expect(confirm).toBeDisabled();
    await user.click(within(card).getByRole('button', { name: /사냥 활/ }));
    await user.click(within(card).getByRole('button', { name: '사냥 활(으)로 시작' }));
    await vi.waitFor(() =>
      expect(screen.queryByRole('region', { name: '시작 무기 선택' })).not.toBeInTheDocument(),
    );
    expect(world.snapshot().character.equipment?.weapon).toBe('hunting_bow');
    expect(screen.getByText(/모험가/)).toBeInTheDocument();
  });

  it('shows the server rejection when it was already chosen elsewhere', async () => {
    const user = userEvent.setup();
    const world = new MockWorld({ scenario: 'fresh' });
    setup(world);
    const card = await screen.findByRole('region', { name: '시작 무기 선택' });
    server.use(
      http.post('/api/worlds/:worldId/actions', () =>
        HttpResponse.json(
          {
            status: 'rejected',
            code: 'STARTING_WEAPON_ALREADY_CHOSEN',
            message: '시작 무기는 이미 골랐다.',
            state_version: 1,
          },
          { status: 422 },
        ),
      ),
    );
    await user.click(within(card).getByRole('button', { name: /단검/ }));
    await user.click(within(card).getByRole('button', { name: /으\)로 시작/ }));
    expect(await within(card).findByRole('alert')).toHaveTextContent('시작 무기는 이미 골랐다.');
  });
});

describe('class sheet', () => {
  const open = async () => {
    const user = userEvent.setup();
    await user.click(await screen.findByRole('tab', { name: '직업' }));
    return { user, sheet: screen.getByRole('region', { name: '직업' }) };
  };

  it('shows only the current job while nothing is selectable', async () => {
    setup(new MockWorld());
    const { sheet } = await open();
    expect(sheet).toHaveTextContent('현재 직업 모험가');
    expect(
      within(sheet).queryByRole('list', { name: '선택할 수 있는 직업' }),
    ).not.toBeInTheDocument();
    expect(within(sheet).queryAllByRole('button')).toHaveLength(0);
  });

  it('after proficiency and a skill unlock the class, the player confirms and the job changes', async () => {
    const world = new MockWorld();
    const queryClient = setup(world);
    const { user, sheet } = await open();
    world.trainWeapon('sword');
    world.trainWeapon('sword');
    world.discoverSkill('guard');
    await queryClient.invalidateQueries({ queryKey: ['snapshot'] });
    const list = await within(sheet).findByRole('list', { name: '선택할 수 있는 직업' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(1);
    await user.click(within(list).getByRole('button', { name: '전사' }));
    await user.click(within(sheet).getByRole('button', { name: /전사의 길로 직업 선택 확정/ }));
    await vi.waitFor(() => expect(sheet).toHaveTextContent('현재 직업 전사'));
    expect(
      within(sheet).queryByRole('list', { name: '선택할 수 있는 직업' }),
    ).not.toBeInTheDocument();
    expect(world.snapshot().character.job).toBe('warrior');
  });
});
