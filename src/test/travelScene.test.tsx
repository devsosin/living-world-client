import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import type { AssetManifest } from '@/domain/assets';
import type { Nearby } from '@/domain/nearby';
import type { WorldSnapshot } from '@/domain/snapshot';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { AssetsContext } from '@/ui/hooks/assetsContext';
import { AppShell } from '@/ui/layout/AppShell';
import { TravelScene } from '@/ui/features/travel-scene/TravelScene';

const nearby = (over: Partial<Nearby['entries'][number]> = {}): Nearby => ({
  radius_km: 3.5,
  as_of_seconds: 1,
  entries: [
    {
      id: 'rm_1',
      kind: 'monster_group',
      tier: 'near',
      label: '고블린 무리',
      attitude: 'hostile',
      bearing: 'n',
      distance_km: 0.4,
      ...over,
    },
  ],
});

/** The mock world, moving north from the gate along a 10 km leg. */
function moving(
  n: Nearby | undefined,
  actions?: (a: string[]) => string[],
  points = [
    { x: 30, y: 70 },
    { x: 30, y: 60 },
  ],
) {
  const s = mockWorld.snapshot();
  const t = s.clock.game_time_seconds;
  const snap: WorldSnapshot = {
    ...s,
    nearby: n,
    available_actions: actions ? (actions(s.available_actions) as never) : s.available_actions,
    movement: {
      path: {
        mode: 'walk',
        points,
        segments: [{ distance_km: 10, seconds: 9000 }],
        total_seconds: 9000,
        total_distance_km: 10,
      },
      started_at_seconds: t - 3000,
      arrives_at_seconds: t + 6000,
      mode: 'walk',
    },
  };
  server.use(http.get('/api/worlds/:id/snapshot', () => HttpResponse.json(snap)));
}

const scene = (id: string) => ({ src: `scenes/${id}.webp`, size: [1280, 720] as [number, number] });
const MANIFEST: AssetManifest = {
  version: 1,
  icons: {},
  scenes: Object.fromEntries(
    ['scene_kingdom_outskirts_01', 'scene_kingdom_outskirts_02', 'scene_terrain_plain_01'].map(
      (id) => [id, scene(id)],
    ),
  ),
};

function setup() {
  const { Wrapper } = createWrapper();
  render(
    <AssetsContext value={MANIFEST}>
      <TravelScene />
    </AssetsContext>,
    { wrapper: Wrapper },
  );
}

beforeEach(() => uiStore.setState({ pickedNearbyId: null, travelSceneFolded: false }));

describe('TravelScene kingdom outskirts (D-119, D-120)', () => {
  it('walking toward the gate from the north shows the outskirts painting', async () => {
    moving(undefined, undefined, [
      { x: 30, y: 60 },
      { x: 30, y: 70 },
    ]);
    setup();
    const scene = await screen.findByTestId('travel-scene');
    expect(scene).toHaveAttribute('data-scene', 'scene_kingdom_outskirts_01');
  });

  it('walking away from the gate keeps the terrain scene', async () => {
    moving(undefined);
    setup();
    const scene = await screen.findByTestId('travel-scene');
    expect(scene.getAttribute('data-scene')).not.toMatch(/kingdom_outskirts/);
  });
});

describe('TravelScene', () => {
  it('renders nothing while the character stands', async () => {
    setup();
    await new Promise((r) => setTimeout(r, 50));
    expect(screen.queryByRole('region', { name: '이동 장면' })).not.toBeInTheDocument();
  });

  it('shows the scene, the walking character and a progress line without a cancel button', async () => {
    moving(nearby({ engageable: undefined, attitude: 'neutral' }));
    setup();
    const scene = await screen.findByTestId('travel-scene');
    expect(within(scene).getByTestId('scene-character')).toBeInTheDocument();
    const region = screen.getByRole('region', { name: '이동 장면' });
    expect(within(region).getByText(/남은 \d/)).toBeInTheDocument();
    expect(within(region).getByRole('progressbar')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /취소/ })).not.toBeInTheDocument();
  });

  it('a close hostile group the server marks engageable is red and can start the fight', async () => {
    const user = userEvent.setup();
    moving(nearby({ engageable: true }));
    setup();
    const marker = await screen.findByRole('button', { name: /고블린 무리/ });
    expect(marker).toHaveAttribute('data-engageable');
    await user.click(marker);
    expect(screen.getByText(/가까움·적대/)).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '전투 시작' }));
    await waitFor(() => expect(mockWorld.snapshot().movement).not.toBeNull());
  });

  it('a hostile group that is not engageable cannot start a fight from the scene', async () => {
    const user = userEvent.setup();
    moving(nearby({ engageable: false }));
    setup();
    await user.click(await screen.findByRole('button', { name: /고블린 무리/ }));
    expect(screen.queryByRole('button', { name: '전투 시작' })).not.toBeInTheDocument();
    // It opens the 주변 tab with the entry picked instead.
    expect(uiStore.getState().mobileTab).toBe('surroundings');
    expect(uiStore.getState().pickedNearbyId).toBe('rm_1');
  });

  it('shows at most 4 markers', async () => {
    const entries = [1, 2, 3, 4, 5, 6].map((i) => ({
      ...nearby().entries[0]!,
      id: `rm_${i}`,
      label: `몬스터${i}`,
      bearing: ['n', 'e', 's', 'w', 'ne', 'se'][i - 1]!,
    }));
    moving({ ...nearby(), entries });
    setup();
    await screen.findByTestId('travel-scene');
    await waitFor(() =>
      expect(document.querySelectorAll('[data-testid="travel-scene"] [data-marker]')).toHaveLength(
        4,
      ),
    );
  });

  it('works on an older server with no nearby block, and folds to the progress line', async () => {
    const user = userEvent.setup();
    moving(undefined);
    setup();
    await screen.findByTestId('travel-scene');
    expect(document.querySelector('[data-marker]')).toBeNull();
    await user.click(screen.getByRole('button', { name: '이동 장면 접기' }));
    expect(screen.queryByTestId('travel-scene')).not.toBeInTheDocument();
    expect(screen.getByRole('progressbar')).toBeInTheDocument();
  });
});

describe('phone placement', () => {
  it('the play tab holds the movement scene but not the 주변 panel; the panel lives only in the 주변 tab', async () => {
    moving(nearby({ engageable: true }));
    const { Wrapper } = createWrapper();
    render(
      <AssetsContext value={MANIFEST}>
        <AppShell />
      </AssetsContext>,
      { wrapper: Wrapper },
    );
    const travel = await screen.findByRole('region', { name: '이동 장면' });
    const panel = screen.getByRole('region', { name: '주변' });
    const play = document.getElementById('panel-play')!;
    // The scene is the movement itself (the walking character), with the markers of what is near.
    expect(play.contains(travel)).toBe(true);
    expect(play.contains(panel)).toBe(false);
    expect(document.getElementById('panel-surroundings')!.contains(panel)).toBe(true);
  });
});
