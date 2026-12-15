import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { WorldMap } from '@/ui/features/map/WorldMap';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';

function setup() {
  const { Wrapper, queryClient } = createWrapper();
  render(<WorldMap />, { wrapper: Wrapper });
  return { queryClient };
}

const territory = (id: string) => screen.findByTestId(`territory-${id}`);

describe('map territory layer', () => {
  it('tints regions by controller, marks contested ones, and names controllers in the legend', async () => {
    setup();
    const gray = await territory('gray_borderlands');
    expect(gray).toHaveAttribute('data-controller', 'redfang_orcs');
    expect(gray).toHaveAttribute('data-contested', 'true');
    expect(await territory('arden_kingdom')).toHaveAttribute('data-contested', 'false');
    // Collapsed by default so the map keeps its height; the 범례 switch opens it over the map.
    expect(screen.queryByRole('list', { name: '범례' })).not.toBeInTheDocument();
    const toggle = screen.getByRole('button', { name: '범례' });
    expect(toggle).toHaveAttribute('aria-expanded', 'false');
    fireEvent.click(toggle);
    expect(toggle).toHaveAttribute('aria-expanded', 'true');
    const legend = screen.getByRole('list', { name: '범례' });
    expect(within(legend).getByText('붉은엄니 부족 통제')).toBeInTheDocument();
    expect(within(legend).getByText('아르덴 왕국 통제')).toBeInTheDocument();
    expect(within(legend).getByText(/분쟁 중/)).toBeInTheDocument();
  });

  it('repaints when the server confirms a new controller', async () => {
    const { queryClient } = setup();
    expect(await territory('gray_borderlands')).toHaveAttribute('data-controller', 'redfang_orcs');
    while (mockWorld.advanceWorld());
    await queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY });
    await waitFor(async () => {
      const gray = await territory('gray_borderlands');
      expect(gray).toHaveAttribute('data-controller', 'arden_kingdom');
      expect(gray).toHaveAttribute('data-contested', 'false');
    });
    expect(screen.queryByText(/분쟁 중 \(빗금\)/)).not.toBeInTheDocument();
  });

  it('toggles the layers', async () => {
    const user = userEvent.setup();
    setup();
    await territory('gray_borderlands');
    await user.click(screen.getByRole('switch', { name: '영토' }));
    expect(screen.queryByTestId('territory')).not.toBeInTheDocument();
    expect(screen.getByRole('switch', { name: '영토' })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByTestId('incident-evt_1')).toBeInTheDocument();
    await user.click(screen.getByRole('switch', { name: '사건' }));
    expect(screen.queryByTestId('incident-evt_1')).not.toBeInTheDocument();
  });

  it('an event pin points at its card in 세계 소식 (play tab, summary open)', async () => {
    uiStore.setState({ mobileTab: 'map' });
    setup();
    fireEvent.click(await screen.findByTestId('incident-evt_1'));
    const s = uiStore.getState();
    expect(s.focusedIncident).toBe('evt_1');
    expect(s.newsOpen).toBe(true);
    expect(s.mobileTab).toBe('play');
  });
});
