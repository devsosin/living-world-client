import { render, screen, within } from '@testing-library/react';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { MobileTabs } from '@/ui/layout/MobileTabs';
import { RefTabs } from '@/ui/layout/RefTabs';

const alertState = vi.hoisted(() => ({ alert: true }));
vi.mock('@/ui/hooks/useSurroundings', async (orig) => ({
  ...(await orig<typeof import('@/ui/hooks/useSurroundings')>()),
  useSurroundingsAlerts: () => ({
    freshSigns: [],
    freshHint: false,
    alert: alertState.alert,
    markAllSeen: () => {},
    markSignSeen: () => {},
  }),
}));

describe('주변 tab badge', () => {
  beforeEach(() => {
    alertState.alert = true;
    uiStore.setState({ mobileTab: 'play', refTab: 'news' });
  });

  it.each([
    ['mobile bottom tab', <MobileTabs key="m" />],
    ['desktop tab', <RefTabs key="r" />],
  ])('%s: a small yellow dot in the top-right corner, not beside the label', (_n, ui) => {
    const { Wrapper } = createWrapper();
    render(ui, { wrapper: Wrapper });
    const tab = screen.getByRole('tab', { name: '주변' });
    const dot = within(tab).getByTestId('tab-dot');
    expect(tab).toHaveClass('relative');
    expect(dot).toHaveClass('absolute', 'top-1.5', 'right-1.5', 'rounded-full', 'bg-yellow-400');
    expect(tab).toHaveAttribute('aria-description', '새 소식 있음');
    expect(tab).not.toHaveTextContent('●');
    // Other tabs never carry it.
    expect(within(screen.getByRole('tab', { name: '지도' })).queryByTestId('tab-dot')).toBeNull();
  });

  it('is gone once the tab is open or there is nothing new', () => {
    const { Wrapper } = createWrapper();
    uiStore.setState({ mobileTab: 'surroundings' });
    const { unmount } = render(<MobileTabs />, { wrapper: Wrapper });
    expect(screen.queryByTestId('tab-dot')).toBeNull();
    unmount();
    uiStore.setState({ mobileTab: 'play' });
    alertState.alert = false;
    render(<MobileTabs />, { wrapper: Wrapper });
    expect(screen.queryByTestId('tab-dot')).toBeNull();
  });
});
