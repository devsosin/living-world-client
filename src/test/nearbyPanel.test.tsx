import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { createWrapper } from '@/test/queryWrapper';
import { NearbyPanel } from '@/ui/features/nearby/NearbyPanel';
import { AppShell } from '@/ui/layout/AppShell';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';
import type { WorldSnapshot } from '@/domain/snapshot';

function setup() {
  const { Wrapper, queryClient } = createWrapper();
  render(<NearbyPanel />, { wrapper: Wrapper });
  return { queryClient };
}

/** Same mock world, with the nearby block and offered actions replaced. */
function serve(edit: (s: WorldSnapshot) => WorldSnapshot) {
  server.use(
    http.get('/api/worlds/:id/snapshot', () => HttpResponse.json(edit(mockWorld.snapshot()))),
  );
}

describe('NearbyPanel', () => {
  it('summarises the list, lists 가까움 and folds 먼 곳/흔적 behind a count', async () => {
    const user = userEvent.setup();
    setup();
    const header = await screen.findByRole('button', { name: /^주변 \d+/ });
    expect(header).toHaveAttribute('aria-expanded', 'true');
    expect(header.textContent).toMatch(/적대/);
    const panel = screen.getByRole('region', { name: '주변' });
    expect(within(panel).getByText('가까움')).toBeInTheDocument();
    const sign = within(panel).getByRole('button', { name: /^흔적/ });
    expect(sign).toHaveAttribute('aria-expanded', 'false');
    expect(within(panel).queryByText('발자국')).not.toBeInTheDocument();
    await user.click(sign);
    expect(await within(panel).findByRole('button', { name: /발자국/ })).toBeInTheDocument();
  });

  it('a row says the attitude in words, direction and distance', async () => {
    setup();
    const row = await screen.findByRole('button', { name: /고블린 무리.*적대/ });
    expect(row).toHaveAccessibleName(/(북|동|남|서)\S* \d(\.\d)? km/);
  });

  it('collapses to the header line', async () => {
    const user = userEvent.setup();
    setup();
    const header = await screen.findByRole('button', { name: /^주변 \d+/ });
    await user.click(header);
    expect(header).toHaveAttribute('aria-expanded', 'false');
    expect(screen.queryByText('가까움')).not.toBeInTheDocument();
  });

  it('says so when nothing is around', async () => {
    serve((s) => ({ ...s, nearby: { ...s.nearby!, entries: [] } }));
    setup();
    expect(await screen.findByText('근처에 눈에 띄는 것이 없다')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '주변 없음' })).toBeInTheDocument();
  });

  it('renders nothing while the server sends no nearby block', async () => {
    serve((s) => {
      const legacy: Partial<WorldSnapshot> = { ...s };
      delete legacy.nearby;
      return legacy as WorldSnapshot;
    });
    const { queryClient } = setup();
    await waitFor(() => expect(queryClient.getQueryData(SNAPSHOT_KEY)).toBeDefined());
    expect(screen.queryByRole('region', { name: '주변' })).not.toBeInTheDocument();
  });

  it('approach: the sheet sends approach_nearby and the server starts the move', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await screen.findByRole('button', { name: /고블린 무리/ }));
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByText('적대')).toBeInTheDocument();
    await user.click(within(sheet).getByRole('button', { name: '접근하기' }));
    await waitFor(() => expect(mockWorld.snapshot().movement).not.toBeNull());
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('no 접근하기 button unless the server offers approach_nearby', async () => {
    const user = userEvent.setup();
    serve((s) => ({
      ...s,
      available_actions: s.available_actions.filter((a) => a !== 'approach_nearby'),
    }));
    setup();
    await user.click(await screen.findByRole('button', { name: /고블린 무리/ }));
    expect(screen.queryByRole('button', { name: '접근하기' })).not.toBeInTheDocument();
    expect(screen.getByText('지금은 다가갈 수 없다.')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('TARGET_NOT_FOUND is shown and the list is refetched', async () => {
    const user = userEvent.setup();
    let reads = 0;
    server.use(
      http.get('/api/worlds/:id/snapshot', () => {
        reads += 1;
        return HttpResponse.json(mockWorld.snapshot());
      }),
      http.post('/api/worlds/:id/actions', () =>
        HttpResponse.json(
          {
            status: 'rejected',
            code: 'TARGET_NOT_FOUND',
            message: '더는 보이지 않는다',
            state_version: 1,
          },
          { status: 404 },
        ),
      ),
    );
    setup();
    await user.click(await screen.findByRole('button', { name: /고블린 무리/ }));
    const before = reads;
    await user.click(screen.getByRole('button', { name: '접근하기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('더는 보이지 않는다');
    await waitFor(() => expect(reads).toBeGreaterThan(before));
  });
});

describe('placement', () => {
  it('is in the map tab (below the map), not in the play or character tabs', async () => {
    const user = userEvent.setup();
    const { Wrapper } = createWrapper();
    render(<AppShell />, { wrapper: Wrapper });
    const panel = await screen.findByRole('region', { name: '주변' });
    expect(document.getElementById('panel-map')!.contains(panel)).toBe(true);
    expect(document.getElementById('panel-play')!.contains(panel)).toBe(false);
    expect(document.getElementById('panel-character')!.contains(panel)).toBe(false);
    await user.click(
      within(screen.getByRole('tablist', { name: '화면 전환' })).getByRole('tab', { name: '지도' }),
    );
    expect(within(panel).getByText(/고블린/)).toBeInTheDocument();
  });
});

describe('play column tabs', () => {
  it('shows 플레이 로그 first and the tactic and army under the 부대/전술 tab', async () => {
    const user = userEvent.setup();
    const { Wrapper } = createWrapper();
    render(<AppShell />, { wrapper: Wrapper });
    const tabs = await screen.findByRole('tablist', { name: '플레이 화면 전환' });
    expect(within(tabs).getByRole('tab', { name: '플레이 로그' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    await user.click(within(tabs).getByRole('tab', { name: '부대/전술' }));
    expect(within(tabs).getByRole('tab', { name: '부대/전술' })).toHaveAttribute(
      'aria-selected',
      'true',
    );
    const panel = document.getElementById('play-panel-army')!;
    expect(await within(panel).findByRole('region', { name: '전술' })).toBeInTheDocument();
    expect(await within(panel).findByRole('region', { name: '부대' })).toBeInTheDocument();
    // Desktop mounts the army content once: the phone 부대 pane stays empty.
    expect(document.getElementById('panel-army')!.textContent).toBe('');
  });
});
