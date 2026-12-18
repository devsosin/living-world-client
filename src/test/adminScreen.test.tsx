import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isAdminPath } from '@/domain/admin';
import { createHttpAdmin } from '@/infrastructure/http/admin';
import { createAdminSession } from '@/infrastructure/http/adminSession';
import { createHttpApi } from '@/infrastructure/http/api';
import { MOCK_ADMIN_TOKEN } from '@/infrastructure/mocks/admin';
import { AdminApp } from '@/ui/features/admin/AdminApp';
import { AdminContext } from '@/ui/hooks/adminContext';
import { ApiContext } from '@/ui/hooks/apiContext';

function setup(initialToken?: string) {
  const store = new Map<string, string>();
  const storage = {
    getItem: (k: string) => store.get(k) ?? null,
    setItem: (k: string, v: string) => void store.set(k, v),
    removeItem: (k: string) => void store.delete(k),
  };
  const session = createAdminSession(storage);
  if (initialToken) session.setToken(initialToken);
  const queryClient = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  render(
    <QueryClientProvider client={queryClient}>
      <ApiContext value={createHttpApi('dev')}>
        <AdminContext value={{ admin: createHttpAdmin(session), session }}>
          <AdminApp />
        </AdminContext>
      </ApiContext>
    </QueryClientProvider>,
  );
  return { session, store };
}

describe('/admin route', () => {
  it('matches the admin path and its children only', () => {
    expect(isAdminPath('/admin')).toBe(true);
    expect(isAdminPath('/admin/audit')).toBe(true);
    expect(isAdminPath('/administrator')).toBe(false);
    expect(isAdminPath('/')).toBe(false);
  });
});

describe('admin screen', () => {
  it('rejects a wrong token and keeps nothing', async () => {
    const user = userEvent.setup();
    const { session, store } = setup();
    await user.type(screen.getByLabelText('관리자 토큰'), 'wrong');
    await user.click(screen.getByRole('button', { name: '들어가기' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('토큰이 맞지 않는다');
    expect(session.getToken()).toBeNull();
    expect(store.size).toBe(0);
  });

  it('keeps an accepted token in session storage and shows every section', async () => {
    const user = userEvent.setup();
    const { session, store } = setup();
    await user.type(screen.getByLabelText('관리자 토큰'), MOCK_ADMIN_TOKEN);
    await user.click(screen.getByRole('button', { name: '들어가기' }));
    for (const name of [
      '세계 일시정지',
      '사건 취소',
      '이벤트 로그',
      'AI 지표',
      'AI 제안',
      '신고',
      '감사 로그',
    ]) {
      expect(await screen.findByRole('region', { name })).toBeInTheDocument();
    }
    expect(session.getToken()).toBe(MOCK_ADMIN_TOKEN);
    expect([...store.values()]).toContain(MOCK_ADMIN_TOKEN);
    await user.click(screen.getByRole('button', { name: '나가기' }));
    expect(screen.getByLabelText('관리자 토큰')).toBeInTheDocument();
    expect(store.size).toBe(0);
  });

  it('pauses the world only after the server answers, and the audit log records it', async () => {
    const user = userEvent.setup();
    setup(MOCK_ADMIN_TOKEN);
    const pause = await screen.findByRole('region', { name: '세계 일시정지' });
    expect(await within(pause).findByText('진행 중')).toBeInTheDocument();
    await user.click(within(pause).getByRole('button', { name: '일시정지' }));
    expect(await within(pause).findByText('멈춰 있다')).toBeInTheDocument();
    const audit = screen.getByRole('region', { name: '감사 로그' });
    expect(await within(audit).findByText('world.pause')).toBeInTheDocument();
  });

  it('cancels an event by number and logs it', async () => {
    const user = userEvent.setup();
    setup(MOCK_ADMIN_TOKEN);
    const section = await screen.findByRole('region', { name: '사건 취소' });
    const cancel = within(section).getByRole('button', { name: '취소' });
    expect(cancel).toBeDisabled();
    await user.type(within(section).getByLabelText('사건 번호'), '42');
    await user.click(cancel);
    expect(await within(section).findByRole('status')).toHaveTextContent('취소 요청을 처리했다');
    const audit = screen.getByRole('region', { name: '감사 로그' });
    expect(await within(audit).findByText('event:42')).toBeInTheDocument();
  });

  it('goes back to the login when the server stops accepting the token', async () => {
    setup('revoked');
    expect(await screen.findByLabelText('관리자 토큰')).toBeInTheDocument();
  });
});
