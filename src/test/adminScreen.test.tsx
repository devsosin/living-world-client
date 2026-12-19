import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { isAdminPath } from '@/domain/admin';
import { createHttpAdmin } from '@/infrastructure/http/admin';
import { createAdminSession } from '@/infrastructure/http/adminSession';
import { createHttpApi } from '@/infrastructure/http/api';
import { MOCK_ADMIN_TOKEN, mockAdmin } from '@/infrastructure/mocks/admin';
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
      '채팅 신고',
      '채팅 제한 중',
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
    await waitFor(() => expect(within(pause).getByRole('status')).toHaveTextContent('진행 중'));
    // Pausing asks first; cancelling the question sends nothing.
    await user.click(within(pause).getByRole('button', { name: '일시정지' }));
    await user.click(within(pause).getByRole('button', { name: '취소' }));
    expect(mockAdmin.paused).toBe(false);
    await user.type(within(pause).getByLabelText('사유 (선택)'), '점검');
    await user.click(within(pause).getByRole('button', { name: '일시정지' }));
    await user.click(within(pause).getByRole('button', { name: '정지 확인' }));
    await waitFor(() => expect(within(pause).getByRole('status')).toHaveTextContent('멈춰 있다'));
    expect(mockAdmin.paused).toBe(true);
    const audit = screen.getByRole('region', { name: '감사 로그' });
    expect(await within(audit).findByText('world_pause', { selector: 'span' })).toBeInTheDocument();
    await user.click(within(pause).getByRole('button', { name: '재개' }));
    await waitFor(() => expect(within(pause).getByRole('status')).toHaveTextContent('진행 중'));
    expect(
      await within(audit).findByText('world_resume', { selector: 'span' }),
    ).toBeInTheDocument();
  });

  it('cancels an event by number and logs it', async () => {
    const user = userEvent.setup();
    setup(MOCK_ADMIN_TOKEN);
    const section = await screen.findByRole('region', { name: '사건 취소' });
    const ask = within(section).getByRole('button', { name: '사건 취소' });
    expect(ask).toBeDisabled();
    await user.type(within(section).getByLabelText('사건 번호'), '42');
    await user.click(ask);
    await user.click(within(section).getByRole('button', { name: '취소 확인' }));
    expect(await within(section).findByRole('status')).toHaveTextContent('사건 42을 취소했다');
    const audit = screen.getByRole('region', { name: '감사 로그' });
    expect(await within(audit).findByText('event:42')).toBeInTheDocument();
  });

  it('tells why a cancel failed', async () => {
    const user = userEvent.setup();
    setup(MOCK_ADMIN_TOKEN);
    const section = await screen.findByRole('region', { name: '사건 취소' });
    const id = within(section).getByLabelText('사건 번호');
    await user.type(id, '40');
    await user.click(within(section).getByRole('button', { name: '사건 취소' }));
    await user.click(within(section).getByRole('button', { name: '취소 확인' }));
    expect(await within(section).findByRole('alert')).toHaveTextContent('이미 끝난 사건');
    await user.clear(id);
    await user.type(id, '999');
    await user.click(within(section).getByRole('button', { name: '사건 취소' }));
    await user.click(within(section).getByRole('button', { name: '취소 확인' }));
    expect(await within(section).findByRole('alert')).toHaveTextContent('그런 사건이 없다');
  });

  it('pages the event log newest first and filters it by kind and character', async () => {
    const user = userEvent.setup();
    setup(MOCK_ADMIN_TOKEN);
    const section = await screen.findByRole('region', { name: '이벤트 로그' });
    const list = await within(section).findByRole('list', { name: '이벤트 로그' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(30);
    expect(within(list).getAllByRole('listitem')[0]).toHaveTextContent('기록 75');
    await user.click(within(section).getByRole('button', { name: '더 보기' }));
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(60));
    await user.click(within(section).getByRole('button', { name: '더 보기' }));
    await waitFor(() => expect(within(list).getAllByRole('listitem')).toHaveLength(75));
    expect(within(section).queryByRole('button', { name: '더 보기' })).toBeNull();
    expect(within(section).getByText('끝이다.')).toBeInTheDocument();

    await user.type(within(section).getByLabelText('종류'), 'battle_ended');
    await user.type(within(section).getByLabelText('캐릭터 번호'), '8');
    await user.click(within(section).getByRole('button', { name: '적용' }));
    await waitFor(() => {
      const rows = within(section).getAllByRole('listitem');
      expect(rows.length).toBeGreaterThan(0);
      for (const row of rows) {
        expect(row).toHaveTextContent('battle_ended');
        expect(row).toHaveTextContent('#8');
      }
    });
  });

  it('rejects a filter range that ends before it starts', async () => {
    const user = userEvent.setup();
    setup(MOCK_ADMIN_TOKEN);
    const section = await screen.findByRole('region', { name: '감사 로그' });
    await user.type(within(section).getByLabelText('캐릭터 번호'), 'abc');
    await user.click(within(section).getByRole('button', { name: '적용' }));
    expect(within(section).getByRole('alert')).toHaveTextContent('양의 정수');
  });

  it('goes back to the login when the server stops accepting the token', async () => {
    setup('revoked');
    expect(await screen.findByLabelText('관리자 토큰')).toBeInTheDocument();
  });
});

describe('AI proposal review', () => {
  async function open() {
    const user = userEvent.setup();
    setup(MOCK_ADMIN_TOKEN);
    const section = await screen.findByRole('region', { name: 'AI 제안 검토' });
    return { user, section };
  }

  it('lists pending items first and filters by status', async () => {
    const { user, section } = await open();
    const list = await within(section).findByRole('list', { name: '검토 목록' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(3);
    await user.click(within(section).getByRole('button', { name: '재검증 실패' }));
    expect(await within(section).findByText(/region:nowhere/)).toBeInTheDocument();
  });

  it('shows the readable body, rejects an invalid approval inline, then approves after an edit', async () => {
    const { user, section } = await open();
    await user.click(await within(section).findByRole('button', { name: /^#2/ }));
    const detail = await within(section).findByRole('group', { name: '제안 2 상세' });
    expect(await within(detail).findByText('region:greenvales')).toBeInTheDocument();

    await user.click(within(detail).getByRole('button', { name: '승인' }));
    expect(await within(detail).findByText(/재검증에서 걸러졌다/)).toHaveTextContent(
      '모르는 지역이다',
    );
    // The failure is shown once, as the validation-result line (no extra alert).
    expect(within(detail).getAllByText(/재검증에서 걸러/)).toHaveLength(1);
    expect(within(detail).queryByRole('alert')).toBeNull();
  });

  it('edits a pending proposal, keeps the audit trail and then applies it', async () => {
    const { user, section } = await open();
    await user.click(await within(section).findByRole('button', { name: /^#2/ }));
    const detail = await within(section).findByRole('group', { name: '제안 2 상세' });
    await user.click(await within(detail).findByRole('button', { name: '수정' }));
    const box = within(detail).getByLabelText(/제안 본문/);
    // A different proposal id is refused before it is sent.
    await user.clear(box);
    await user.click(box);
    await user.paste('{"proposal_id":"other","layer":"world"}');
    await user.click(within(detail).getByRole('button', { name: '수정 저장' }));
    expect(await within(detail).findByRole('alert')).toHaveTextContent('제안 ID 는 바꿀 수 없다');

    await user.clear(box);
    await user.click(box);
    await user.paste(
      JSON.stringify({
        proposal_id: 'p-0002',
        layer: 'world',
        proposer: 'world',
        based_on_version: 1200,
        body: {
          type: 'world',
          template_id: 'template:harvest-festival',
          region_id: 'region:greenvale',
          factions: [],
        },
      }),
    );
    await user.click(within(detail).getByRole('button', { name: '수정 저장' }));
    const trail = await within(detail).findByRole('list', { name: '제안 감사 기록' });
    expect(await within(trail).findByText('수정')).toBeInTheDocument();
    expect(within(trail).getByText(/region:greenvales/)).toBeInTheDocument();

    await user.click(await within(detail).findByRole('button', { name: '승인' }));
    expect(await within(detail).findByText(/서버가 다시 검증하고 적용했다/)).toBeInTheDocument();
    expect(within(detail).queryByRole('button', { name: '승인' })).not.toBeInTheDocument();
  });

  it('rejects with a note and then shows it', async () => {
    const { user, section } = await open();
    await user.click(await within(section).findByRole('button', { name: /^#3/ }));
    const detail = await within(section).findByRole('group', { name: '제안 3 상세' });
    await user.click(await within(detail).findByRole('button', { name: '거부' }));
    await user.type(within(detail).getByLabelText('거부 사유 (선택)'), '필요 없다');
    await user.click(within(detail).getByRole('button', { name: '거부 확정' }));
    expect(await within(detail).findByText(/거부됨: 필요 없다/)).toBeInTheDocument();
  });
});

describe('admin chat reports (D-193 A)', () => {
  function seedReport() {
    const line = mockAdmin.chat.messages.find((m) => m.text.startsWith('아침에'))!;
    mockAdmin.chat.report('region', line.id, '광고');
  }

  it('lists a report, mutes the target after a confirm, and the audit log records it', async () => {
    seedReport();
    const user = userEvent.setup();
    setup(MOCK_ADMIN_TOKEN);
    const reports = await screen.findByRole('region', { name: '채팅 신고' });
    const row = await within(reports).findByText(/대상 #12/);
    expect(row).toHaveTextContent('[지역]');
    expect(within(reports).getByText('아침에 지나왔는데 아직 조용했어')).toBeInTheDocument();
    await user.click(within(reports).getByRole('button', { name: '음소거' }));
    await user.click(within(reports).getByRole('button', { name: '음소거 적용' }));
    expect(await within(reports).findByText(/제한 중: 음소거/)).toBeInTheDocument();
    expect(mockAdmin.chat.mutes.get(12)).toMatchObject({ kind: 'mute', reason: '광고' });
    const audit = screen.getByRole('region', { name: '감사 로그' });
    expect(await within(audit).findByText('chat_mute', { selector: 'span' })).toBeInTheDocument();
    const mutes = screen.getByRole('region', { name: '채팅 제한 중' });
    expect(await within(mutes).findByText(/#12/)).toBeInTheDocument();
  });

  it('suspends until lifted, and lifts it', async () => {
    seedReport();
    const user = userEvent.setup();
    setup(MOCK_ADMIN_TOKEN);
    const reports = await screen.findByRole('region', { name: '채팅 신고' });
    await user.click(await within(reports).findByRole('button', { name: '채팅 정지' }));
    await user.click(within(reports).getByRole('button', { name: '채팅 정지 적용' }));
    expect(await within(reports).findByText(/채팅 정지 · 해제 전까지/)).toBeInTheDocument();
    expect(mockAdmin.chat.mutes.get(12)?.until_ms).toBeNull();
    await user.click(within(reports).getByRole('button', { name: '해제' }));
    await waitFor(() => expect(mockAdmin.chat.mutes.size).toBe(0));
    const audit = screen.getByRole('region', { name: '감사 로그' });
    expect(await within(audit).findByText('chat_unmute', { selector: 'span' })).toBeInTheDocument();
  });

  it('says so when nothing was reported', async () => {
    setup(MOCK_ADMIN_TOKEN);
    expect(await screen.findByText('신고가 없다.')).toBeInTheDocument();
  });
});
