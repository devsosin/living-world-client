import { act, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { battleStore } from '@/state/battleStore';
import { createWrapper } from '@/test/queryWrapper';
import userEvent from '@testing-library/user-event';
import { CANCEL_CONFIRM_MS } from '@/ui/common/CancelMoveButton';
import { WorldMap } from '@/ui/features/map/WorldMap';

/** jsdom has no layout: an identity screen matrix makes client coordinates = map coordinates. */
beforeAll(() => {
  const identity = { inverse: () => ({ a: 1, b: 0, c: 0, d: 1, e: 0, f: 0 }) };
  Object.defineProperty(SVGElement.prototype, 'getScreenCTM', { value: () => identity });
});

function renderMap() {
  const { Wrapper, queryClient } = createWrapper();
  return { queryClient, ...render(<WorldMap />, { wrapper: Wrapper }) };
}

const svg = async () => within(await screen.findByRole('group', { name: '월드 지도' }));
const tap = async (x: number, y: number) => {
  const map = await screen.findByRole('group', { name: '월드 지도' });
  fireEvent.click(map, { clientX: x, clientY: y });
};
const confirmButton = () => screen.findByRole('button', { name: '여기로 이동' });

describe('map move flow: select → preview → confirm', () => {
  it('shows a preview with time and distance, and sends nothing until confirmed', async () => {
    const posted = vi.fn();
    server.use(http.post('/api/worlds/:worldId/actions', () => (posted(), HttpResponse.json({}))));
    renderMap();
    await tap(36, 74);
    const confirm = await confirmButton();
    await waitFor(() => expect(confirm).toBeEnabled());
    expect(screen.getByRole('status')).toHaveTextContent(/\(36, 74\) · 게임 .*분 · \d+\.\d km$/);
    expect(screen.getByTestId('target')).toHaveAttribute('data-status', 'ready');
    expect(posted).not.toHaveBeenCalled();
    expect(mockWorld.snapshot().movement).toBeNull();
  });

  it('confirm sends move_to_point; the marker then follows the server path', async () => {
    renderMap();
    await tap(36, 74);
    const confirm = await confirmButton();
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    expect(await screen.findByTestId('trail-active')).toBeInTheDocument();
    expect(screen.getByTestId('destination')).toBeInTheDocument();
    expect(screen.getByTestId('player-marker')).toHaveAttribute('data-moving', 'true');
    expect(screen.getByTestId('player-marker')).toHaveAccessibleName(/이동 중 \d+%/);
    expect(screen.queryByTestId('trail-preview')).toBeNull();
  });

  it('while moving, a map click previews and sends move_to_point directly, no cancel_move (CLT-118)', async () => {
    const posted: string[] = [];
    server.events.on('request:start', async ({ request }) => {
      if (request.method === 'POST' && request.url.endsWith('/actions')) {
        posted.push(((await request.clone().json()) as { action_id: string }).action_id);
      }
    });
    renderMap();
    await tap(36, 74);
    const confirm = await confirmButton();
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    await screen.findByTestId('trail-active');
    posted.length = 0;
    await tap(10, 10);
    // the server previews while moving, so the usual confirm step shows
    const again = await confirmButton();
    await waitFor(() => expect(again).toBeEnabled());
    expect(posted).toEqual([]);
    fireEvent.click(again);
    await waitFor(() => expect(posted).toEqual(['move_to_point']));
    await waitFor(() => {
      const m = mockWorld.snapshot().movement;
      expect(m?.path.points.at(-1)).toEqual({ x: 10, y: 10 });
    });
    server.events.removeAllListeners();
  });

  it('unreachable shows the server reason and marks the clicked spot; no confirm possible', async () => {
    renderMap();
    await tap(60, 50);
    expect(await screen.findByRole('alert')).toHaveTextContent('그곳에는 갈 수 없습니다.');
    expect(screen.getByTestId('target')).toHaveAttribute('data-status', 'blocked');
    expect(screen.getByRole('button', { name: '여기로 이동' })).toBeDisabled();
    expect(screen.queryByTestId('trail-preview')).toBeNull();
  });

  it('a node click picks that place; confirm sends move_to_location and arrives at the node (CLT-17)', async () => {
    renderMap();
    const node = await screen.findByRole('button', { name: /북쪽 숲, 탐험 지역/ });
    fireEvent.keyDown(node, { key: 'Enter' }); // keyboard works too
    expect(await screen.findByText(/북쪽 숲 · /)).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: '여기로 이동' });
    await waitFor(() => expect(confirm).toBeEnabled());
    expect(node).toHaveAttribute('aria-pressed', 'true');
    fireEvent.click(confirm);
    await waitFor(() => expect(mockWorld.snapshot().movement).not.toBeNull());
    const { character, movement } = mockWorld.snapshot();
    expect(character.position).toMatchObject({ type: 'on_route', to: 'north_forest' });
    expect(movement?.to).toBe('north_forest');
  });

  it('a node far from the current one (no route) falls back to a point move at its coordinates', async () => {
    renderMap();
    const node = await screen.findByRole('button', { name: /회색 협곡, 분쟁 지역/ });
    fireEvent.click(node);
    expect(await screen.findByText(/\(32, 55\)/)).toBeInTheDocument();
    const confirm = screen.getByRole('button', { name: '여기로 이동' });
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    await waitFor(() => expect(mockWorld.snapshot().movement).not.toBeNull());
    expect(mockWorld.snapshot().character.position.type).toBe('on_path');
  });

  it('cancelling the selection clears the preview', async () => {
    renderMap();
    await tap(36, 74);
    await screen.findByTestId('trail-preview');
    fireEvent.click(screen.getByRole('button', { name: '닫기' }));
    expect(screen.queryByTestId('trail-preview')).toBeNull();
    expect(screen.queryByTestId('target')).toBeNull();
    expect(screen.queryByTestId('move-popup')).toBeNull();
  });

  it('shows the route info in a popup over the map, closable with Escape', async () => {
    renderMap();
    expect(screen.queryByTestId('move-popup')).toBeNull();
    await tap(36, 74);
    const popup = await screen.findByRole('dialog', { name: '이동 정보' });
    // It floats inside the map box, not in the flow below it.
    expect(popup.parentElement).toBe(
      screen.getByRole('group', { name: '월드 지도' }).parentElement,
    );
    expect(within(popup).getByRole('button', { name: '여기로 이동' })).toBeInTheDocument();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByTestId('move-popup')).toBeNull();
  });

  it('a newer target replaces the earlier one', async () => {
    renderMap();
    await tap(36, 74);
    await screen.findByTestId('trail-preview');
    await tap(30, 60);
    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('(30, 60)'));
  });

  it('is disabled in a battle (move_to_point not offered or battle running)', async () => {
    act(() =>
      battleStore
        .getState()
        .startBattle({ battle_id: 1 } as Parameters<
          ReturnType<typeof battleStore.getState>['startBattle']
        >[0]),
    );
    renderMap();
    expect(await screen.findByText(/지금은 지도에서/)).toBeInTheDocument();
    await tap(36, 74);
    expect(screen.queryByTestId('target')).toBeNull();
  });

  it('shows the server rejection of the confirm request (e.g. stale state)', async () => {
    server.use(
      http.post('/api/worlds/:worldId/actions', () =>
        HttpResponse.json(
          { status: 'rejected', code: 'UNREACHABLE', message: '길이 막혔다', state_version: 1 },
          { status: 422 },
        ),
      ),
    );
    renderMap();
    await tap(36, 74);
    const confirm = await confirmButton();
    await waitFor(() => expect(confirm).toBeEnabled());
    fireEvent.click(confirm);
    expect(await screen.findByText('길이 막혔다')).toBeInTheDocument();
    await svg();
  });
});

describe('cancel move on the map (CLT-119)', () => {
  const startMove = () =>
    mockWorld.submit({
      action_id: 'move_to_location',
      target_id: 'north_forest',
      expected_state_version: mockWorld.snapshot().state_version,
      idempotency_key: `cm-${Math.random()}`,
    });

  it('is absent while standing, and needs a second tap while moving', async () => {
    const user = userEvent.setup();
    const { queryClient } = renderMap();
    await svg();
    await tap(36, 74);
    await confirmButton();
    expect(screen.queryByRole('button', { name: '이동 취소' })).toBeNull();
    startMove();
    await act(() => queryClient.invalidateQueries({ queryKey: ['snapshot'] }));
    await tap(40, 70);
    expect(await confirmButton()).toBeInTheDocument();
    await user.click(await screen.findByRole('button', { name: '이동 취소' }));
    expect(mockWorld.snapshot().movement).not.toBeNull();
    await user.click(await screen.findByRole('button', { name: '정말 취소?' }));
    await waitFor(() => expect(mockWorld.snapshot().movement).toBeNull());
    await waitFor(() => expect(screen.queryByRole('button', { name: '이동 취소' })).toBeNull());
  });

  it('the armed cancel reverts after 3 s without a second tap', async () => {
    const user = userEvent.setup();
    const { queryClient } = renderMap();
    await svg();
    startMove();
    await act(() => queryClient.invalidateQueries({ queryKey: ['snapshot'] }));
    await tap(40, 70);
    await user.click(await screen.findByRole('button', { name: '이동 취소' }));
    await screen.findByRole('button', { name: '정말 취소?' });
    await waitFor(
      () => expect(screen.getByRole('button', { name: '이동 취소' })).toBeInTheDocument(),
      {
        timeout: CANCEL_CONFIRM_MS + 1500,
      },
    );
    expect(mockWorld.snapshot().movement).not.toBeNull();
  }, 10_000);
});

describe('move popup dismissal', () => {
  it('closes on a tap outside the popup and the map, not on a tap inside it', async () => {
    renderMap();
    await tap(36, 74);
    const popup = await screen.findByTestId('move-popup');
    fireEvent.pointerDown(popup);
    expect(screen.getByTestId('move-popup')).toBeInTheDocument();
    fireEvent.pointerDown(document.body);
    await waitFor(() => expect(screen.queryByTestId('move-popup')).toBeNull());
  });
});

describe('map move flow enablement', () => {
  it('is off when the server does not offer move_to_point', async () => {
    server.use(
      http.get('/api/worlds/:worldId/snapshot', () =>
        HttpResponse.json({ ...mockWorld.snapshot(), available_actions: ['rest'] }),
      ),
    );
    renderMap();
    expect(await screen.findByText(/지금은 지도에서/)).toBeInTheDocument();
    await tap(36, 74);
    expect(screen.queryByTestId('target')).toBeNull();
  });

  it('is on after stopping at a point (at_point), starting from that point', async () => {
    server.use(
      http.get('/api/worlds/:worldId/snapshot', () => {
        const s = mockWorld.snapshot();
        return HttpResponse.json({
          ...s,
          character: { ...s.character, position: { type: 'at_point', point: { x: 36, y: 74 } } },
        });
      }),
    );
    renderMap();
    expect(await screen.findByTestId('player-marker')).toHaveAttribute('data-moving', 'false');
    expect(screen.getByText('지도를 눌러 목적지를 고르세요.')).toBeInTheDocument();
  });
});
