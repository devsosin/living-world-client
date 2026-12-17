import { render, screen, waitFor, within } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { createWrapper } from '@/test/queryWrapper';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';
import { CharacterPanel } from '@/ui/features/character/CharacterPanel';
import { ArmyPanel } from '@/ui/features/character/ArmyPanel';

function setup() {
  const { Wrapper, queryClient, api } = createWrapper();
  render(
    <>
      <CharacterPanel />
      <ArmyPanel />
    </>,
    { wrapper: Wrapper },
  );
  return { queryClient, api };
}

const refetch = (qc: ReturnType<typeof setup>['queryClient']) =>
  qc.invalidateQueries({ queryKey: SNAPSHOT_KEY });

describe('CharacterPanel', () => {
  beforeEach(() => mockWorld.reset());

  it('shows the snapshot: stats, gold, food, location, clock and an empty army', async () => {
    setup();
    expect(screen.getByRole('status')).toBeInTheDocument();
    expect(await screen.findByRole('heading', { name: '레온' })).toBeInTheDocument();
    expect(screen.getByText(/Lv\.4 모험가 · 대기/)).toBeInTheDocument();
    expect(screen.getByRole('meter', { name: 'HP' })).toHaveAttribute('aria-valuetext', '82 / 100');
    expect(screen.getByRole('meter', { name: 'MP' })).toHaveAttribute('aria-valuetext', '30 / 40');
    expect(screen.getByText('120 G')).toBeInTheDocument();
    expect(screen.getByText('아르덴 성문')).toBeInTheDocument();
    // The clock lives in the status bar (phone) and the news header (desktop), not here.
    expect(screen.queryByLabelText('게임 시각')).not.toBeInTheDocument();
    expect(screen.getByText('지휘 슬롯 0/8')).toBeInTheDocument();
    expect(screen.getByText('용병 0 · 사병 0 · 몬스터 0')).toBeInTheDocument();
    expect(screen.getByText(/부대원이 없습니다/)).toBeInTheDocument();
  });

  it('draws the exp bar from the server thresholds and the level with grouping (CLT-159)', async () => {
    const { queryClient } = setup();
    await screen.findByRole('heading', { name: '레온' });
    // Lv.4: exp 520 inside [452, 805).
    expect(screen.getByRole('meter', { name: '경험치 68 / 353' })).toHaveAttribute(
      'aria-valuenow',
      '68',
    );
    mockWorld.gainLevels(5000);
    await refetch(queryClient);
    expect(await screen.findByText(/Lv\.999 모험가/)).toBeInTheDocument();
    expect(screen.queryByText(/최고/)).toBeNull();
    expect(screen.queryByRole('meter', { name: /경험치/ })).toBeNull();
  });

  it('updates after a confirmed move: status and location change', async () => {
    const { queryClient } = setup();
    await screen.findByRole('heading', { name: '레온' });
    mockWorld.submit({
      action_id: 'move_to_location',
      target_id: 'north_forest',
      expected_state_version: 1,
      idempotency_key: 'k1',
    });
    await refetch(queryClient);
    await waitFor(() => expect(screen.getByText(/이동 중/, { selector: 'p' })).toBeInTheDocument());
    expect(screen.getByText('아르덴 성문 → 북쪽 숲 (이동 중)')).toBeInTheDocument();
  });

  it('after an encounter stops a route move the location reads "between", not "moving" (CLT-16)', async () => {
    const { queryClient } = setup();
    await screen.findByRole('heading', { name: '레온' });
    const snap = mockWorld.snapshot();
    // Server order: move_started → encounter_started (stopped, movement cleared) → battle_started.
    server.use(
      http.get('/api/worlds/dev/snapshot', () =>
        HttpResponse.json({
          ...snap,
          movement: null,
          encounter: { id: 1, species: 'wolf', name: '늑대', tameable: true },
          character: {
            ...snap.character,
            position: {
              type: 'stopped_on_route',
              route: 'gate_north_forest',
              from: 'gate',
              to: 'north_forest',
              traveled_seconds: 360,
            },
          },
        }),
      ),
    );
    await refetch(queryClient);
    expect(await screen.findByText('아르덴 성문과 북쪽 숲 사이')).toBeInTheDocument();
    expect(screen.queryByText(/→ .*\(이동 중\)/)).not.toBeInTheDocument();
  });

  it('shows an enlisted monster and the used slot count', async () => {
    const { queryClient } = setup();
    await screen.findByRole('heading', { name: '레온' });
    const snap = mockWorld.snapshot();
    expect(snap.army.units).toHaveLength(0);
    server.use(
      http.get('/api/worlds/dev/snapshot', () =>
        HttpResponse.json({
          ...snap,
          army: {
            units: [
              {
                id: 7,
                name: '회색 늑대',
                kind: { type: 'captured_monster', species: 'wolf' },
                stats: snap.character.stats,
                hp: 10,
                status: 'injured',
              },
            ],
          },
        }),
      ),
    );
    await refetch(queryClient);
    const army = await screen.findByRole('region', { name: '부대' });
    expect(within(army).getByText('지휘 슬롯 1/8')).toBeInTheDocument();
    expect(within(army).getByText('용병 0 · 사병 0 · 몬스터 1')).toBeInTheDocument();
    expect(within(army).getByText('회색 늑대')).toBeInTheDocument();
    expect(within(army).getByText('부상')).toBeInTheDocument();
  });

  it('shows an error with retry, and recovers', async () => {
    server.use(http.get('/api/worlds/dev/snapshot', () => new HttpResponse(null, { status: 500 })));
    setup();
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('불러오지 못했습니다');
    server.resetHandlers();
    alert.querySelector('button')!.click();
    expect(await screen.findByRole('heading', { name: '레온' })).toBeInTheDocument();
  });

  it('has no command button except the tactic entry of the army panel', async () => {
    setup();
    await screen.findByRole('heading', { name: '레온' });
    // The 진형 editor only edits a local draft until 저장 (CLT-79), so it is not a command entry point here.
    const names = screen
      .queryAllByRole('button')
      .filter((b) => !b.closest('section[aria-label="진형"]'))
      .map((b) => b.textContent);
    // Equipment slots (상태 tab) are buttons that only open a detail; no server command here.
    expect(names.filter((n) => n !== '전술 설정' && !/^(무기|방어구|장신구)/.test(n!))).toEqual([]);
  });
});
