import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { createHttpAccount } from '@/infrastructure/http/account';
import { createPlayerSession } from '@/infrastructure/http/playerSession';
import { mockAccounts } from '@/infrastructure/mocks/accounts';
import { AccountContext } from '@/ui/hooks/accountContext';
import { AccountGate } from '@/ui/features/account/AccountGate';

function mount() {
  const session = createPlayerSession(localStorage, sessionStorage);
  const account = createHttpAccount(session);
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  const view = render(
    <QueryClientProvider client={client}>
      <AccountContext value={{ account, session }}>
        <AccountGate>
          <p>게임 화면</p>
        </AccountGate>
      </AccountContext>
    </QueryClientProvider>,
  );
  return { session, account, view };
}

describe('AccountGate', () => {
  it('first visit: code once (copy, confirm) → name → game', async () => {
    const user = userEvent.setup();
    const { session } = mount();

    const code = await screen.findByLabelText('복구 코드');
    expect(code.textContent).toMatch(/^([A-Z0-9]{5}-){5}[A-Z0-9]{5}$/);
    expect(screen.queryByText('게임 화면')).toBeNull();
    const next = screen.getByRole('button', { name: '다음' });
    expect(next).toHaveProperty('disabled', true);
    await user.click(screen.getByRole('checkbox', { name: '안전한 곳에 저장했어요' }));
    await user.click(next);
    expect(session.getPendingRecoveryCode()).toBeNull();

    const name = await screen.findByLabelText(/캐릭터 이름/);
    await user.type(name, '하늘');
    await user.click(screen.getByRole('button', { name: '세계로 들어가기' }));
    expect(await screen.findByText('게임 화면')).toBeTruthy();
  });

  it('a reload before confirming still shows the same code', async () => {
    const { view } = mount();
    const first = (await screen.findByLabelText('복구 코드')).textContent;
    view.unmount();
    mount();
    expect((await screen.findByLabelText('복구 코드')).textContent).toBe(first);
  });

  it('makes one guest account even when rendered twice (StrictMode)', async () => {
    const spy = vi.spyOn(mockAccounts, 'createGuest');
    const session = createPlayerSession(localStorage, sessionStorage);
    const account = createHttpAccount(session);
    const { StrictMode } = await import('react');
    render(
      <StrictMode>
        <QueryClientProvider client={new QueryClient()}>
          <AccountContext value={{ account, session }}>
            <AccountGate>
              <p>게임 화면</p>
            </AccountGate>
          </AccountContext>
        </QueryClientProvider>
      </StrictMode>,
    );
    await screen.findByLabelText('복구 코드');
    expect(spy).toHaveBeenCalledTimes(1);
  });

  it('shows the name problem and the server refusing a taken name, then accepts another', async () => {
    const user = userEvent.setup();
    const other = createHttpAccount(createPlayerSession(null, null));
    await other.createGuest();
    await other.createCharacter('하늘');
    mount();
    await user.click(await screen.findByRole('checkbox'));
    await user.click(screen.getByRole('button', { name: '다음' }));
    const name = await screen.findByLabelText(/캐릭터 이름/);
    await user.click(screen.getByRole('button', { name: '세계로 들어가기' }));
    expect((await screen.findByRole('alert')).textContent).toContain('이름을 입력');
    await user.type(name, '하늘');
    await user.click(screen.getByRole('button', { name: '세계로 들어가기' }));
    expect((await screen.findByRole('alert')).textContent).toContain('이미 쓰고 있는');
    await user.clear(name);
    await user.type(name, '달');
    await user.click(screen.getByRole('button', { name: '세계로 들어가기' }));
    expect(await screen.findByText('게임 화면')).toBeTruthy();
  });

  it('returning visit resumes straight into the game', async () => {
    const session = createPlayerSession(localStorage, sessionStorage);
    const account = createHttpAccount(session);
    await account.createGuest();
    await account.createCharacter('하늘');
    session.setPendingRecoveryCode(null);
    mount();
    expect(await screen.findByText('게임 화면')).toBeTruthy();
  });

  it('an expired session asks for the recovery code and signs back in', async () => {
    const user = userEvent.setup();
    const session = createPlayerSession(localStorage, sessionStorage);
    const account = createHttpAccount(session);
    const guest = await account.createGuest();
    await account.createCharacter('하늘');
    session.setPendingRecoveryCode(null);
    mockAccounts.expireAll();
    mount();

    const field = await screen.findByLabelText('복구 코드');
    await user.type(field, 'AAAAA-AAAAA-AAAAA-AAAAA-AAAAA-AAAAA');
    await user.click(screen.getByRole('button', { name: '이어서 하기' }));
    expect((await screen.findByRole('alert')).textContent).toContain('복구 코드가 맞지 않아요');

    await user.clear(field);
    await user.type(field, guest.recoveryCode);
    await user.click(screen.getByRole('button', { name: '이어서 하기' }));
    expect(await screen.findByText('게임 화면')).toBeTruthy();
  });

  it('starting over from the recover screen needs a confirm, then shows a new code', async () => {
    const user = userEvent.setup();
    const session = createPlayerSession(localStorage, sessionStorage);
    await createHttpAccount(session).createGuest();
    session.setPendingRecoveryCode(null);
    mockAccounts.expireAll();
    mount();
    await user.click(await screen.findByRole('button', { name: /새로 시작하기/ }));
    expect(screen.getByRole('group', { name: '새로 시작 확인' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: '새로 시작' }));
    expect(await screen.findByRole('heading', { name: '복구 코드를 저장해 두세요' })).toBeTruthy();
  });

  it('says so when the world takes no new character, and lets the player check again', async () => {
    const user = userEvent.setup();
    mockAccounts.worldFull = true;
    const session = createPlayerSession(localStorage, sessionStorage);
    await createHttpAccount(session).createGuest();
    session.setPendingRecoveryCode(null);
    mount();
    expect(await screen.findByRole('heading', { name: '지금은 들어갈 수 없어요' })).toBeTruthy();
    mockAccounts.worldFull = false;
    await user.click(screen.getByRole('button', { name: '다시 확인' }));
    await waitFor(() => expect(screen.getByLabelText(/캐릭터 이름/)).toBeTruthy());
  });
});
