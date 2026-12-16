import { render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import userEvent from '@testing-library/user-event';
import { createHandlers } from '@/infrastructure/mocks/handlers';
import { MockWorld } from '@/infrastructure/mocks/mockWorld';
import { server } from '@/infrastructure/mocks/server';
import { createWrapper } from '@/test/queryWrapper';
import { ArmyPanel } from '@/ui/features/character/ArmyPanel';
import { formationStore } from '@/state/formationStore';

function setup(world = new MockWorld({ slotLimit: 4 })) {
  server.use(...createHandlers(world));
  const { Wrapper } = createWrapper();
  render(<ArmyPanel />, { wrapper: Wrapper });
  return world;
}

const wolf = { id: 1, species: 'wolf', hp: 40, max_hp: 40 };
const bear = { id: 2, species: 'wolf', hp: 40, max_hp: 40 };

beforeEach(() => formationStore.getState().reset());

/** Chips in roster order: 0 = the player, then the army. */
async function chip(index: number) {
  const group = await screen.findByRole('group', { name: '진형에 놓을 유닛' });
  return within(group).getAllByRole('button')[index]!;
}

describe('formation editor (CLT-79)', () => {
  it('draws the server grid: only allowed cells are buttons', async () => {
    const world = new MockWorld({ slotLimit: 4 });
    setup(world);
    const grid = await screen.findByRole('group', { name: '진형 격자' });
    const { grid: g } = world.snapshot().formation!;
    expect(within(grid).getAllByRole('button')).toHaveLength(g.allowed.length);
    expect(within(grid).getAllByTestId('formation-blocked-cell')).toHaveLength(
      g.cols * g.rows - g.allowed.length,
    );
  });

  it('places, swaps and saves one set_formation; the saved cells come back from the server', async () => {
    const user = userEvent.setup();
    const world = new MockWorld({ slotLimit: 4 });
    world.settleTamed([wolf, bear]);
    setup(world);
    const grid = await screen.findByRole('group', { name: '진형 격자' });
    await user.click(await chip(1));
    await user.click(within(grid).getByRole('button', { name: '열 2 행 2, 비어 있음' }));
    await user.click(await chip(2));
    await user.click(within(grid).getByRole('button', { name: '열 3 행 3, 비어 있음' }));
    // swap: pick the wolf on its cell, tap the bear's cell
    await user.click(within(grid).getByRole('button', { name: /열 2 행 2, .* 놓임/ }));
    await user.click(within(grid).getByRole('button', { name: /열 3 행 3, .* 놓임/ }));
    expect(world.snapshot().formation!.cells).toEqual([]);
    await user.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(world.snapshot().formation!.cells).toHaveLength(2));
    const cells = world.snapshot().formation!.cells;
    expect(cells.find((c) => c.unit_id === world.snapshot().army.units[0]!.id)).toMatchObject({
      col: 2,
      row: 2,
    });
    expect(cells.find((c) => c.unit_id === world.snapshot().army.units[1]!.id)).toMatchObject({
      col: 1,
      row: 1,
    });
    await waitFor(() => expect(screen.getByRole('button', { name: '저장' })).toBeDisabled());
  });

  it('clears with "자동 배치로 되돌리기" then 저장 (empty cells)', async () => {
    const user = userEvent.setup();
    const world = new MockWorld({ slotLimit: 4 });
    world.settleTamed([wolf]);
    setup(world);
    const grid = await screen.findByRole('group', { name: '진형 격자' });
    await user.click(await chip(1));
    await user.click(within(grid).getByRole('button', { name: '열 2 행 2, 비어 있음' }));
    await user.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(world.snapshot().formation!.cells).toHaveLength(1));
    await user.click(await screen.findByRole('button', { name: '자동 배치로 되돌리기' }));
    await user.click(screen.getByRole('button', { name: '저장' }));
    await waitFor(() => expect(world.snapshot().formation!.cells).toEqual([]));
  });

  it('shows the server rejection verbatim and keeps the draft', async () => {
    const user = userEvent.setup();
    setup();
    server.use(
      http.post('/api/worlds/:worldId/actions', () =>
        HttpResponse.json(
          {
            status: 'rejected',
            code: 'INVALID_ACTION',
            message: '그 칸에는 놓을 수 없습니다.',
            state_version: 1,
          },
          { status: 422 },
        ),
      ),
    );
    const grid = await screen.findByRole('group', { name: '진형 격자' });
    await user.click(await chip(0));
    await user.click(within(grid).getByRole('button', { name: '열 2 행 2, 비어 있음' }));
    await user.click(screen.getByRole('button', { name: '저장' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('그 칸에는 놓을 수 없습니다.');
    expect(within(grid).getByRole('button', { name: /열 2 행 2, .* 놓임/ })).toBeInTheDocument();
  });

  it('leaves the army tab as before when the snapshot has no formation', async () => {
    const world = new MockWorld({ slotLimit: 4 });
    const snap = world.snapshot();
    delete (snap as { formation?: unknown }).formation;
    server.use(...createHandlers(world));
    server.use(http.get('/api/worlds/:worldId/snapshot', () => HttpResponse.json(snap)));
    const { Wrapper } = createWrapper();
    render(<ArmyPanel />, { wrapper: Wrapper });
    await screen.findByRole('region', { name: '전술' });
    expect(screen.queryByRole('region', { name: '진형' })).toBeNull();
  });
});

describe('formation editor on a phone (CLT-80)', () => {
  const realMatchMedia = globalThis.matchMedia;
  beforeEach(() => {
    // Below the lg breakpoint: the phone layout.
    globalThis.matchMedia = ((query: string) => ({
      matches: false,
      media: query,
      addEventListener: () => {},
      removeEventListener: () => {},
    })) as unknown as typeof matchMedia;
  });
  afterEach(() => {
    globalThis.matchMedia = realMatchMedia;
  });

  it('zooms into the placeable columns with an inert whole-field thumbnail above', async () => {
    const world = new MockWorld({ slotLimit: 4 });
    setup(world);
    const area = await screen.findByRole('region', { name: '놓을 수 있는 영역(확대)' });
    const grid = within(area).getByRole('group', { name: '진형 격자' });
    // columns 0..4 × 8 rows are drawn, never the enemy half
    expect(grid.children).toHaveLength(5 * 8);
    expect(grid.getAttribute('style')).toContain('repeat(5, minmax(2.75rem');
    expect(screen.getByTestId('formation-thumbnail')).toHaveAttribute('aria-hidden', 'true');
    // every cell is at least 44 px (h-11 / min-w-11 = 2.75rem)
    for (const cell of grid.children) expect(cell.className).toMatch(/h-11 min-w-11/);
  });

  it('tap a chip, tap a cell to place; tap a placed cell to pick it up; swap by tapping another', async () => {
    const user = userEvent.setup();
    const world = new MockWorld({ slotLimit: 4 });
    world.settleTamed([wolf, bear]);
    setup(world);
    const grid = await screen.findByRole('group', { name: '진형 격자' });
    await user.click(await chip(1));
    expect(screen.getByRole('status')).toHaveTextContent('선택됨');
    await user.click(within(grid).getByRole('button', { name: '열 2 행 2, 비어 있음' }));
    expect(screen.getByRole('status')).toHaveTextContent('열 2 행 2에 놓았습니다');
    await user.click(await chip(2));
    await user.click(within(grid).getByRole('button', { name: '열 3 행 2, 비어 있음' }));
    // pick up the first by tapping its cell, then drop it on the second: they trade places
    await user.click(within(grid).getByRole('button', { name: '열 2 행 2, 늑대 놓임' }));
    expect(
      within(grid).getByRole('button', { name: '열 2 행 2, 늑대 놓임, 선택됨' }),
    ).toBeVisible();
    await user.click(within(grid).getByRole('button', { name: '열 3 행 2, 늑대 놓임' }));
    expect(screen.getByRole('status')).toHaveTextContent('자리를 바꿨습니다');
    expect((await chip(1)).textContent).toContain('열 3 행 2');
    expect((await chip(2)).textContent).toContain('열 2 행 2');
  });

  it('does not let a unit that sits out for morale be placed', async () => {
    const world = new MockWorld({ slotLimit: 4 });
    world.settleTamed([wolf]);
    const snap = world.snapshot();
    snap.army.units[0]!.morale = 10;
    snap.army.units[0]!.battle_ready = false;
    server.use(
      http.get('/api/worlds/:worldId/snapshot', () => HttpResponse.json(snap)),
      ...createHandlers(world),
    );
    const { Wrapper } = createWrapper();
    render(<ArmyPanel />, { wrapper: Wrapper });
    const sitting = await chip(1);
    expect(sitting).toBeDisabled();
    expect(sitting).toHaveTextContent('불참');
  });
});
