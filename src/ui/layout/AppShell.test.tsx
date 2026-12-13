import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MOBILE_TABS } from '@/domain/tabs';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { AppShell } from './AppShell';

function renderShell() {
  const { Wrapper } = createWrapper();
  return render(<AppShell />, { wrapper: Wrapper });
}

const selected = () =>
  screen
    .getAllByRole('tab')
    .filter((t) => t.getAttribute('aria-selected') === 'true')
    .map((t) => t.textContent);

describe('AppShell', () => {
  beforeEach(() => uiStore.setState({ mobileTab: 'play', railOpen: true }));

  it('has the designed mobile tabs: play, character, map, army, bestiary', () => {
    renderShell();
    expect(screen.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      '플레이',
      '캐릭터',
      '지도',
      '부대',
      '도감',
    ]);
    expect(MOBILE_TABS).toHaveLength(5);
  });

  it('starts on the play tab and switches tabs', async () => {
    renderShell();
    expect(selected()).toEqual(['플레이']);
    for (const name of ['캐릭터', '지도', '부대', '도감']) {
      await userEvent.click(screen.getByRole('tab', { name }));
      expect(selected()).toEqual([name]);
    }
  });

  it('renders every panel in the DOM (desktop shows them all)', async () => {
    renderShell();
    for (const name of ['플레이 로그', '캐릭터', '부대', '세계 소식', '지도', '도감']) {
      expect(await screen.findByRole('region', { name })).toBeInTheDocument();
    }
  });

  it('shows the world time with its time of day in the 세계 소식 header', async () => {
    renderShell();
    const news = screen.getByRole('region', { name: '세계 소식' });
    const clock = await within(news).findByLabelText('게임 시각');
    expect(clock).toHaveTextContent(
      /^제국력 3년 12일차 \d\d시 \d\d분 \d\d초 · (새벽|아침|낮|저녁|밤)$/,
    );
  });

  it('keeps the location / HP / time bar when the tab changes', async () => {
    renderShell();
    const bar = screen.getByRole('banner', { name: '상태 바' });
    expect(await within(bar).findByText('아르덴 성문')).toBeInTheDocument();
    expect(within(bar).getByLabelText('HP')).toHaveTextContent('HP 82/100');
    expect(within(bar).getByLabelText('게임 시각')).toBeInTheDocument();
    for (const name of ['캐릭터', '지도', '부대', '도감']) {
      await userEvent.click(screen.getByRole('tab', { name }));
      expect(screen.getByRole('banner', { name: '상태 바' })).toBeVisible();
    }
  });

  it('gives the rail a collapse toggle that keeps the log in the DOM', async () => {
    renderShell();
    const toggle = await screen.findByRole('button', { name: /행동 접기/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    await userEvent.click(toggle);
    expect(screen.getByRole('button', { name: /행동 펼치기/ })).toHaveAttribute(
      'aria-expanded',
      'false',
    );
    expect(screen.getByRole('region', { name: '플레이 로그' })).toBeInTheDocument();
  });
});
