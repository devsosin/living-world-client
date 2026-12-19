import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { resetWithSpecialAction } from '@/test/specialRail';
import { MOBILE_TABS } from '@/domain/tabs';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { AppShell } from './AppShell';

function renderShell() {
  const { Wrapper } = createWrapper();
  return render(<AppShell />, { wrapper: Wrapper });
}

const phoneTabs = () => within(screen.getByRole('tablist', { name: '화면 전환' }));
const selected = () =>
  phoneTabs()
    .getAllByRole('tab')
    .filter((t) => t.getAttribute('aria-selected') === 'true')
    .map((t) => t.textContent);

describe('AppShell', () => {
  beforeEach(() => {
    uiStore.setState({ mobileTab: 'play', refTab: 'news', railOpen: true });
    resetWithSpecialAction(); // the rail shows only special actions
  });

  it('has the designed mobile tabs: play, character, map, 주변, 채팅, army, bestiary', () => {
    renderShell();
    expect(
      phoneTabs()
        .getAllByRole('tab')
        .map((t) => t.textContent),
    ).toEqual(['플레이', '캐릭터', '지도', '주변', '채팅', '부대', '도감']);
    expect(MOBILE_TABS).toHaveLength(7);
  });

  it('starts on the play tab and switches tabs', async () => {
    renderShell();
    expect(selected()).toEqual(['플레이']);
    for (const name of ['캐릭터', '지도', '주변', '부대', '도감']) {
      await userEvent.click(phoneTabs().getByRole('tab', { name }));
      expect(selected()).toEqual([name]);
    }
  });

  it('renders every panel in the DOM (desktop shows them all)', async () => {
    renderShell();
    for (const name of [
      '플레이 로그',
      '캐릭터',
      '부대',
      '세계 소식',
      '채팅',
      '지도',
      '주변',
      '도감',
    ]) {
      expect(await screen.findByRole('region', { name })).toBeInTheDocument();
    }
  });

  it('has reference tabs (세계 소식, 채팅, 지도, 주변, 도감) for medium widths and switches them', async () => {
    renderShell();
    const refTabs = within(screen.getByRole('tablist', { name: '자료 전환' }));
    expect(refTabs.getAllByRole('tab').map((t) => t.textContent)).toEqual([
      '세계 소식',
      '채팅',
      '지도',
      '주변',
      '도감',
    ]);
    expect(refTabs.getByRole('tab', { selected: true })).toHaveTextContent('세계 소식');
    await userEvent.click(refTabs.getByRole('tab', { name: '지도' }));
    expect(uiStore.getState().refTab).toBe('map');
    expect(refTabs.getByRole('tab', { selected: true })).toHaveTextContent('지도');
    // The play log and the action rail are not part of the reference tabs: they stay put.
    expect(screen.getByRole('region', { name: '플레이 로그' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /행동 접기/ })).toBeInTheDocument();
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
      await userEvent.click(phoneTabs().getByRole('tab', { name }));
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

describe('AppShell when the session was replaced', () => {
  afterEach(() => uiStore.setState({ connection: 'idle' }));

  it('keeps the last state visible but inert behind the notice', () => {
    uiStore.setState({ connection: 'replaced' });
    resetWithSpecialAction();
    const { container } = renderShell();
    expect(screen.getByRole('alertdialog', { name: '다른 곳에서 접속했어요' })).toBeTruthy();
    expect(container.querySelector('main')?.closest('[inert]')).not.toBeNull();
  });
});
