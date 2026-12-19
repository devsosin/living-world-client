import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { http, HttpResponse } from 'msw';
import { server } from '@/infrastructure/mocks/server';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { BattleRecordsSheet } from '@/ui/features/replay/BattleRecordsSheet';
import { ReplayScreen } from '@/ui/features/replay/ReplayScreen';

function renderAll() {
  const { Wrapper } = createWrapper();
  render(
    <Wrapper>
      <BattleRecordsSheet />
      <ReplayScreen />
    </Wrapper>,
  );
}

afterEach(() => {
  uiStore.setState({ replayBattleId: null, recordsOpen: false });
});

describe('battle replay (CLT-115)', () => {
  it('lists the records and opens one with the scrubber, speeds and play/pause', async () => {
    const user = userEvent.setup();
    uiStore.setState({ recordsOpen: true });
    renderAll();
    const buttons = await screen.findAllByRole('button', { name: /다시 보기$/ });
    expect(screen.getByText('옛 규칙 버전')).toBeInTheDocument();
    await user.click(buttons[0]!);
    expect(await screen.findByText('다시 보기 — 기록된 전투입니다')).toBeInTheDocument();
    const scrub = await screen.findByRole('slider', { name: '재생 위치' });
    expect(scrub).toHaveAttribute('max', '60');
    expect(screen.queryByTestId('rule-outdated')).toBeNull();
    expect(screen.getByRole('button', { name: '2배' })).toHaveAttribute('aria-pressed', 'false');
    await user.click(screen.getByRole('button', { name: '2배' }));
    expect(screen.getByRole('button', { name: '2배' })).toHaveAttribute('aria-pressed', 'true');
    await user.click(screen.getByRole('button', { name: '재생' }));
    expect(screen.getByRole('button', { name: '일시정지' })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '일시정지' }));
    // Seeking moves the position and the live counts follow the stored frames.
    fireEvent.change(scrub, { target: { value: '60' } });
    await waitFor(() => expect(scrub).toHaveValue('60'));
    expect(screen.getByText(/아군 \d+명/)).toHaveTextContent('적 0명');
  });

  it('tells a joint battle record apart and names the members on the stored fight (CLT-365)', async () => {
    uiStore.setState({ replayBattleId: 9002 });
    renderAll();
    expect(await screen.findByTestId('joint-replay')).toHaveTextContent(
      '공동 전투 기록 — 파티원 2명',
    );
    expect(screen.queryByTestId('rule-outdated')).toBeNull();
  });

  it('marks joint records in the list with the 공동 tag and the members, and only those', async () => {
    uiStore.setState({ recordsOpen: true });
    renderAll();
    const list = await screen.findByRole('list', { name: '전투 기록 목록' });
    const rows = within(list).getAllByRole('listitem');
    expect(within(rows[0]!).getByText('공동')).toBeInTheDocument();
    expect(within(rows[0]!).getByLabelText('참가자')).toBeInTheDocument();
    expect(within(rows[1]!).queryByText('공동')).toBeNull();
    expect(within(rows[1]!).queryByLabelText('참가자')).toBeNull();
  });

  it('does not mark a one-player record as joint', async () => {
    uiStore.setState({ replayBattleId: 9001 });
    renderAll();
    await screen.findByRole('slider', { name: '재생 위치' });
    expect(screen.queryByTestId('joint-replay')).toBeNull();
  });

  it('marks an older-rule record', async () => {
    uiStore.setState({ replayBattleId: 9000 });
    renderAll();
    expect(await screen.findByTestId('rule-outdated')).toHaveTextContent('옛 규칙 버전 기록');
  });

  it('says a record in an unknown format can no longer be played', async () => {
    server.use(
      http.get('/api/battles/:id/replay', () =>
        HttpResponse.json({}, { headers: { 'X-Format-Version': '2' } }),
      ),
    );
    uiStore.setState({ replayBattleId: 9001 });
    renderAll();
    expect(await screen.findByText('더 이상 재생할 수 없습니다.')).toBeInTheDocument();
  });
});
