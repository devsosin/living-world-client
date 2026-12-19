import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { createWrapper } from '@/test/queryWrapper';
import { SurroundingsPanel } from '@/ui/features/surroundings/SurroundingsPanel';
import { AppShell } from '@/ui/layout/AppShell';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';
import type { WorldSnapshot } from '@/domain/snapshot';

function setup() {
  const { Wrapper, queryClient } = createWrapper();
  render(<SurroundingsPanel />, { wrapper: Wrapper });
  return { queryClient };
}

/** A row of the by-bearing list (the scene markers carry the same names). */
async function listRow(name: RegExp) {
  return within(await screen.findByRole('group', { name: '방위별 목록' })).findByRole('button', {
    name,
  });
}

/** Same mock world, with the nearby block and offered actions replaced. */
function serve(edit: (s: WorldSnapshot) => WorldSnapshot) {
  server.use(
    http.get('/api/worlds/:id/snapshot', () => HttpResponse.json(edit(mockWorld.snapshot()))),
  );
}

describe('SurroundingsPanel', () => {
  it('summarises the list and groups the rows by bearing, closest first', async () => {
    setup();
    const header = await screen.findByRole('heading', { name: /^주변 \d+/ });
    expect(header.textContent).toMatch(/적대/);
    const list = screen.getByRole('group', { name: '방위별 목록' });
    const headings = within(list)
      .getAllByRole('heading', { level: 3 })
      .map((h) => h.textContent!.replace(/\d+$/, '').trim());
    // Clockwise from north; each heading is a bearing word (or 여기).
    const order = ['여기', '북', '북동', '동', '남동', '남', '남서', '서', '북서', '그 밖'];
    const idx = headings.map((h) => order.indexOf(h));
    expect(idx.every((i) => i >= 0)).toBe(true);
    expect([...idx].sort((a, b) => a - b)).toEqual(idx);
    expect(within(list).getByRole('button', { name: /발자국/ })).toBeInTheDocument();
  });

  it('a row says the attitude in words, bearing and distance', async () => {
    setup();
    const list = await screen.findByRole('group', { name: '방위별 목록' });
    const row = await within(list).findByRole('button', { name: /고블린 무리.*적대/ });
    expect(row).toHaveAccessibleName(/(북|동|남|서)\S* \d(\.\d)? km/);
  });

  it('shows the scene with a marker per entry, and a marker pick highlights its row', async () => {
    const user = userEvent.setup();
    setup();
    const scene = await screen.findByTestId('surroundings-scene');
    const marker = await within(scene).findByRole('button', { name: /고블린 무리/ });
    expect(marker).toHaveAttribute('data-hostile');
    await user.click(marker);
    const list = screen.getByRole('group', { name: '방위별 목록' });
    const row = within(list).getByRole('button', { name: /고블린 무리/ });
    expect(row.className).toMatch(/ring-amber-300/);
    expect(marker).toHaveAttribute('aria-pressed', 'true');
    // No painting in the test manifest: flat ground.
    expect(scene).toHaveAttribute('data-scene', 'flat');
  });

  it('says so when nothing is around', async () => {
    serve((s) => ({ ...s, nearby: { ...s.nearby!, entries: [] } }));
    setup();
    expect(await screen.findByText('근처에 눈에 띄는 것이 없다')).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: '주변 없음' })).toBeInTheDocument();
  });

  it('an older server without a nearby block still shows the ground and an empty list', async () => {
    serve((s) => {
      const legacy: Partial<WorldSnapshot> = { ...s };
      delete legacy.nearby;
      return legacy as WorldSnapshot;
    });
    const { queryClient } = setup();
    await waitFor(() => expect(queryClient.getQueryData(SNAPSHOT_KEY)).toBeDefined());
    expect(await screen.findByTestId('surroundings-scene')).toBeInTheDocument();
    expect(screen.getByText('근처에 눈에 띄는 것이 없다')).toBeInTheDocument();
  });

  it('approach: the sheet sends approach_nearby and the server starts the move', async () => {
    const user = userEvent.setup();
    setup();
    await user.click(await listRow(/고블린 무리/));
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
    await user.click(await listRow(/고블린 무리/));
    expect(screen.queryByRole('button', { name: '접근하기' })).not.toBeInTheDocument();
    expect(screen.getByText('지금은 다가갈 수 없다.')).toBeInTheDocument();
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('an entry held by another fight says 조우 중 and its 접근하기 is disabled with the server reason', async () => {
    const user = userEvent.setup();
    mockWorld.setEngaged(['rm_1']);
    setup();
    const row = await listRow(/고블린 무리.*조우 중/);
    expect(within(row).getByText(/조우 중/)).toBeInTheDocument();
    await user.click(row);
    const sheet = screen.getByRole('dialog');
    expect(within(sheet).getByText('이미 조우 중인 개체다')).toBeInTheDocument();
    expect(within(sheet).getByRole('button', { name: '접근하기' })).toBeDisabled();
    expect(within(sheet).queryByRole('group', { name: '접근 수단' })).not.toBeInTheDocument();
  });

  it('근처의 모험가: strangers show name, job, bearing and distance only; party members show HP', async () => {
    mockWorld.setStrangers([{ name: '카이', job: '궁수', point: { x: 30, y: 68.5 } }]);
    setup();
    const list = await screen.findByRole('region', { name: '근처의 모험가' });
    const row = within(list).getByText('카이').closest('li')!;
    expect(row).toHaveTextContent(/궁수/);
    expect(row).toHaveTextContent(/(북|동|남|서)\S* \d(\.\d)? km/);
    expect(within(row).queryByRole('meter')).not.toBeInTheDocument();
  });

  it('no 근처의 모험가 section when the server sends no players', async () => {
    setup();
    await screen.findByRole('group', { name: '방위별 목록' });
    expect(screen.queryByRole('region', { name: '근처의 모험가' })).not.toBeInTheDocument();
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
    await user.click(await listRow(/고블린 무리/));
    const before = reads;
    await user.click(screen.getByRole('button', { name: '접근하기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('더는 보이지 않는다');
    await waitFor(() => expect(reads).toBeGreaterThan(before));
  });
});

describe('placement', () => {
  it('is its own 주변 tab, not in the map, play or character tabs', async () => {
    const user = userEvent.setup();
    const { Wrapper } = createWrapper();
    render(<AppShell />, { wrapper: Wrapper });
    const panel = await screen.findByRole('region', { name: '주변' });
    expect(document.getElementById('panel-surroundings')!.contains(panel)).toBe(true);
    expect(document.getElementById('panel-map')!.contains(panel)).toBe(false);
    expect(document.getElementById('panel-play')!.contains(panel)).toBe(false);
    expect(document.getElementById('panel-character')!.contains(panel)).toBe(false);
    await user.click(
      within(screen.getByRole('tablist', { name: '화면 전환' })).getByRole('tab', { name: '주변' }),
    );
    expect(within(panel).getAllByText(/고블린/).length).toBeGreaterThan(0);
  });

  it('the map tab no longer has a nearby list under it', async () => {
    const { Wrapper } = createWrapper();
    render(<AppShell />, { wrapper: Wrapper });
    await screen.findByRole('region', { name: '주변' });
    const map = document.getElementById('panel-map')!;
    expect(within(map).queryByRole('heading', { name: /^주변/ })).not.toBeInTheDocument();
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
