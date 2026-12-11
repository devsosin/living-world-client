import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { AppShell } from './AppShell';

describe('AppShell', () => {
  it('starts on the game tab and switches tabs', async () => {
    render(<AppShell />);
    const game = screen.getByRole('tab', { name: '게임' });
    expect(game).toHaveAttribute('aria-selected', 'true');

    await userEvent.click(screen.getByRole('tab', { name: '지도' }));
    expect(screen.getByRole('tab', { name: '지도' })).toHaveAttribute('aria-selected', 'true');
    expect(game).toHaveAttribute('aria-selected', 'false');
  });

  it('renders all four placeholder panels', () => {
    render(<AppShell />);
    for (const name of ['게임 화면', '세계 소식', '지도', '도감']) {
      expect(screen.getByRole('region', { name })).toBeInTheDocument();
    }
  });
});
