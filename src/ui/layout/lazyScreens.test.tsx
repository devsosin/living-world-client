import { render, screen } from '@testing-library/react';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';

vi.unmock('@/ui/layout/lazyScreens');

describe('lazy screens', () => {
  afterEach(() => uiStore.setState({ shopOpen: false }));

  it('requests a sheet chunk only once it is wanted and keeps it mounted afterwards', async () => {
    const { OnDemand } = await import('./lazyScreens');
    const { rerender } = render(
      <OnDemand wanted={false}>
        <p>sheet</p>
      </OnDemand>,
    );
    expect(screen.queryByText('sheet')).toBeNull();
    rerender(
      <OnDemand wanted>
        <p>sheet</p>
      </OnDemand>,
    );
    expect(screen.getByText('sheet')).toBeInTheDocument();
    rerender(
      <OnDemand wanted={false}>
        <p>sheet</p>
      </OnDemand>,
    );
    expect(screen.getByText('sheet')).toBeInTheDocument();
  });

  it('shows the pane fallback while the map chunk loads, then the map', async () => {
    const { AppShell } = await import('./AppShell');
    const { Wrapper } = createWrapper();
    render(<AppShell />, { wrapper: Wrapper });
    expect((await screen.findAllByRole('status')).length).toBeGreaterThan(0);
    expect(await screen.findByRole('region', { name: /지도/ })).toBeInTheDocument();
  });
});
