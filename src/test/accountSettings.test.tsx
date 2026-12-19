import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createHttpAccount } from '@/infrastructure/http/account';
import { createPlayerSession } from '@/infrastructure/http/playerSession';
import { AccountContext } from '@/ui/hooks/accountContext';
import { AccountSettings } from '@/ui/features/account/AccountSettings';

describe('AccountSettings', () => {
  it('renders nothing without accounts', () => {
    render(<AccountSettings />);
    expect(screen.queryByRole('button', { name: '계정' })).toBeNull();
  });

  it('shows the character, explains the code cannot be shown again, and logs out after a confirm', async () => {
    const user = userEvent.setup();
    const session = createPlayerSession(localStorage, sessionStorage);
    const account = createHttpAccount(session);
    await account.createGuest();
    await account.createCharacter('하늘');
    render(
      <QueryClientProvider client={new QueryClient()}>
        <AccountContext value={{ account, session }}>
          <AccountSettings />
        </AccountContext>
      </QueryClientProvider>,
    );
    await user.click(screen.getByRole('button', { name: '계정' }));
    expect(await screen.findByText('하늘 (Lv.1)')).toBeTruthy();
    expect(screen.getByText(/다시 볼 수 없어요/)).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '이 기기에서 나가기' }));
    expect(session.getToken()).not.toBeNull();
    await user.click(screen.getByRole('button', { name: '나가기' }));
    await vi.waitFor(() => expect(session.getToken()).toBeNull());
  });
});
