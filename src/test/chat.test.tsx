import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import type { ChatMessage } from '@/domain/chat';
import { mockAdmin } from '@/infrastructure/mocks/admin';
import { MOCK_SELF } from '@/infrastructure/mocks/chat';
import { uiStore } from '@/state/uiStore';
import { createWrapper } from '@/test/queryWrapper';
import { ChatPanel } from '@/ui/features/chat/ChatPanel';
import { createRealtimeHandlers } from '@/ui/hooks/realtimeHandlers';
import { MobileTabs } from '@/ui/layout/MobileTabs';

const chat = () => mockAdmin.chat;

function setup() {
  uiStore.setState({ refTab: 'chat', mobileTab: 'chat' });
  const w = createWrapper();
  render(<ChatPanel />, { wrapper: w.Wrapper });
  const handlers = createRealtimeHandlers({
    queryClient: w.queryClient,
    sink: () => {},
    setConnection: () => {},
  });
  return { ...w, handlers };
}

describe('chat panel', () => {
  it('shows the channel history with server lines apart from player lines', async () => {
    setup();
    expect(await screen.findByText('북문 쪽 길은 지금 안전해요?')).toBeInTheDocument();
    // Region: two lines by 미라 in one minute share one name.
    expect(screen.getAllByText('미라')).toHaveLength(1);
    await userEvent.click(screen.getByRole('tab', { name: '세계 소식' }));
    const news = (await screen.findByText('북쪽 숲에서 늑대 무리가 목격되었다.')).closest('li')!;
    expect(news).toHaveClass('italic');
    // Read-only channel: no send box.
    expect(screen.queryByLabelText(/채팅 입력/)).toBeNull();
  });

  it('draws a sent line only from the server answer, then clears the box', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByText('북문 쪽 길은 지금 안전해요?');
    const box = screen.getByLabelText('지역 채팅 입력');
    await user.type(box, '  안녕하세요  {Enter}');
    const mine = await screen.findByText('안녕하세요');
    expect(within(mine.closest('li')!).getByText('레온')).toBeInTheDocument();
    expect(box).toHaveValue('');
    // Our own line has no report/block menu.
    expect(within(mine.closest('li')!).queryByRole('button')).toBeNull();
  });

  it('tells a mute with the server text and keeps what was typed', async () => {
    const user = userEvent.setup();
    chat().setMute(MOCK_SELF, { kind: 'mute', reason: '도배', duration_seconds: 600 });
    setup();
    await screen.findByText('북문 쪽 길은 지금 안전해요?');
    await user.type(screen.getByLabelText('지역 채팅 입력'), '여보세요{Enter}');
    expect(await screen.findByRole('alert')).toHaveTextContent('운영자가 채팅을 막았다 (도배)');
    expect(screen.getByLabelText('지역 채팅 입력')).toHaveValue('여보세요');
  });

  it('tells a rate limit', async () => {
    const user = userEvent.setup();
    setup();
    await screen.findByText('북문 쪽 길은 지금 안전해요?');
    const box = screen.getByLabelText('지역 채팅 입력');
    for (let i = 0; i < 6; i++) await user.type(box, `글${i}{Enter}`);
    expect(await screen.findByRole('alert')).toHaveTextContent('너무 빠르다');
  });

  it('adds a line that arrives over the socket, and counts it unread on another channel', async () => {
    const { handlers } = setup();
    await screen.findByText('북문 쪽 길은 지금 안전해요?');
    act(() =>
      handlers.onChat!({
        id: 300,
        channel: 'region',
        sender: { character_id: 12, name: '토빈' },
        text: '방금 도착',
        sent_at_ms: Date.now(),
      } satisfies ChatMessage),
    );
    expect(await screen.findByText('방금 도착')).toBeInTheDocument();
    // The server stores the line and pushes it; the party list is fetched when opened.
    const pushed = chat().receive('party', { character_id: 12, name: '토빈' }, '파티 글');
    act(() => handlers.onChat!(pushed));
    expect(screen.getByRole('tab', { name: /파티/ })).toHaveTextContent('1');
    await userEvent.click(screen.getByRole('tab', { name: /파티/ }));
    expect(await screen.findByText('파티 글')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: '파티' })).not.toHaveTextContent('1');
  });

  it('reports a line from its ⋯ menu: a record only, and the server keeps it', async () => {
    const user = userEvent.setup();
    setup();
    const line = (await screen.findByText('아침에 지나왔는데 아직 조용했어')).closest('li')!;
    await user.click(within(line).getByRole('button', { name: '토빈 글 메뉴' }));
    const sheet = screen.getByRole('dialog', { name: '토빈' });
    expect(within(sheet).getByRole('button', { name: '신고하기' })).toBeDisabled();
    await user.click(within(sheet).getByRole('button', { name: '광고' }));
    await user.click(within(sheet).getByRole('button', { name: '신고하기' }));
    expect(await within(sheet).findByRole('status')).toHaveTextContent('바로 제재되지는 않는다');
    expect(chat().reports).toHaveLength(1);
    expect(chat().reports[0]).toMatchObject({ target_character_id: 12, reason: '광고' });
    expect(chat().mutes.size).toBe(0);
  });

  it('opens the same menu by holding a line', async () => {
    setup();
    const line = await screen.findByText('북문 쪽 길은 지금 안전해요?');
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      fireEvent.pointerDown(line.closest('li')!, { button: 0, clientX: 5, clientY: 5 });
      act(() => void vi.advanceTimersByTime(500));
    } finally {
      vi.useRealTimers();
    }
    expect(await screen.findByRole('dialog', { name: '미라' })).toBeInTheDocument();
  });

  it('does not open it when the finger moves (scrolling)', async () => {
    setup();
    const line = (await screen.findByText('북문 쪽 길은 지금 안전해요?')).closest('li')!;
    vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
    try {
      fireEvent.pointerDown(line, { button: 0, clientX: 5, clientY: 5 });
      fireEvent.pointerMove(line, { clientX: 5, clientY: 60 });
      act(() => void vi.advanceTimersByTime(800));
    } finally {
      vi.useRealTimers();
    }
    expect(screen.queryByRole('dialog')).toBeNull();
  });

  it('blocks a sender after a confirm, hides their lines, and unblocks from the list', async () => {
    const user = userEvent.setup();
    setup();
    const line = (await screen.findByText('아침에 지나왔는데 아직 조용했어')).closest('li')!;
    await user.click(within(line).getByRole('button', { name: '토빈 글 메뉴' }));
    await user.click(screen.getByRole('button', { name: '토빈 차단' }));
    await user.click(screen.getByRole('button', { name: '차단' }));
    await screen.findByRole('button', { name: '차단 1' });
    expect(screen.queryByText('아침에 지나왔는데 아직 조용했어')).toBeNull();
    expect(screen.getByText('북문 쪽 길은 지금 안전해요?')).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: '차단 1' }));
    await user.click(await screen.findByRole('button', { name: '해제' }));
    expect(await screen.findByText('아침에 지나왔는데 아직 조용했어')).toBeInTheDocument();
  });
});

describe('chat unread badge on the phone tab', () => {
  it('shows a dot while another tab is open, with the count for assistive tech, and not on the chat tab', async () => {
    const { Wrapper, handlers } = (() => {
      const w = createWrapper();
      return {
        Wrapper: w.Wrapper,
        handlers: createRealtimeHandlers({
          queryClient: w.queryClient,
          sink: () => {},
          setConnection: () => {},
        }),
      };
    })();
    uiStore.setState({ mobileTab: 'play' });
    render(<MobileTabs />, { wrapper: Wrapper });
    const tab = screen.getByRole('tab', { name: '채팅' });
    expect(within(tab).queryByTestId('tab-dot')).toBeNull();
    act(() =>
      handlers.onChat!({
        id: 1,
        channel: 'region',
        sender: { character_id: 12, name: '토빈' },
        text: 'x',
        sent_at_ms: 1,
      }),
    );
    expect(within(tab).getByTestId('tab-dot')).toBeInTheDocument();
    expect(tab).toHaveAttribute('aria-description', '안 읽은 채팅 1');
    act(() => uiStore.getState().setMobileTab('chat'));
    expect(within(tab).queryByTestId('tab-dot')).toBeNull();
  });
});
