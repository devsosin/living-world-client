import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { uiStore } from '@/state/uiStore';
import { SessionReplacedNotice } from './SessionReplacedNotice';

describe('SessionReplacedNotice', () => {
  it.each(['open', 'reconnecting', 'closed'] as const)('is hidden while %s', (connection) => {
    uiStore.setState({ connection });
    render(<SessionReplacedNotice onReconnect={() => {}} />);
    expect(screen.queryByRole('alertdialog')).toBeNull();
  });

  it('shows the notice with one button that reconnects here', async () => {
    uiStore.setState({ connection: 'replaced' });
    const onReconnect = vi.fn();
    render(<SessionReplacedNotice onReconnect={onReconnect} />);
    expect(screen.getByRole('alertdialog', { name: '다른 곳에서 접속했어요' })).toBeTruthy();
    const button = screen.getByRole('button', { name: '여기서 다시 접속' });
    expect(document.activeElement).toBe(button);
    await userEvent.click(button);
    expect(onReconnect).toHaveBeenCalledOnce();
  });
});
