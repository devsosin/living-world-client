import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { WorldNews } from '@/ui/features/world-news/WorldNews';
import { EVENT_LOG_KEY } from '@/ui/hooks/useEventLog';

function setup(compact = false) {
  const { Wrapper, queryClient } = createWrapper();
  render(<WorldNews compact={compact} />, { wrapper: Wrapper });
  return { queryClient };
}

describe('WorldNews', () => {
  it('shows open events as cards with state, region, progress and time left', async () => {
    setup();
    const list = await screen.findByRole('list', { name: '사건' });
    const cards = within(list).getAllByRole('listitem');
    expect(cards).toHaveLength(2);
    expect(cards[0]).toHaveTextContent('진행 중');
    expect(cards[0]).toHaveTextContent('오크 식량난');
    expect(cards[0]).toHaveTextContent('회색 협곡 지대');
    expect(cards[0]).toHaveTextContent('25%');
    expect(cards[0]).toHaveTextContent(/남은 시간 \d/);
    expect(cards[1]).toHaveTextContent('예고');
  });

  it('lists confirmed news newest first and ignores other events', async () => {
    const { queryClient } = setup();
    await screen.findByRole('list', { name: '사건' });
    while (mockWorld.advanceWorld());
    queryClient.setQueryData(EVENT_LOG_KEY, [...mockWorld.events]);
    const news = within(await screen.findByRole('list', { name: '최근 소식' })).getAllByRole(
      'listitem',
    );
    expect(news.map((n) => n.textContent)).toEqual([
      expect.stringContaining('통제권이'),
      expect.stringContaining('국경전이 끝났다'),
      expect.stringContaining('국경전 2단계'),
      expect.stringContaining('시작되었다'),
    ]);
    expect(news[0]).toHaveTextContent('영토');
  });

  it('phone summary is folded by default, shows the latest line, and expands', async () => {
    const user = userEvent.setup();
    const { queryClient } = setup(true);
    const toggle = await screen.findByRole('button', { name: /세계 소식/ });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    await waitFor(() => expect(toggle).toHaveTextContent('진행 중인 사건 2건'));
    while (mockWorld.advanceWorld());
    queryClient.setQueryData(EVENT_LOG_KEY, [...mockWorld.events]);
    expect(await screen.findByRole('button', { name: /통제권이/ })).toBeInTheDocument();
    await user.click(toggle);
    expect(uiStore.getState().newsOpen).toBe(true);
    expect(await screen.findByRole('list', { name: '최근 소식' })).toBeInTheDocument();
  });
});
