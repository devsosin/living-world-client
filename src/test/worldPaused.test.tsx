import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockAdmin } from '@/infrastructure/mocks/admin';
import { ChatInput } from '@/ui/features/chat/ChatInput';
import { WorldPausedNotice } from '@/ui/features/game-screen/WorldPausedNotice';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { createWrapper } from '@/test/queryWrapper';

function Harness() {
  const { submit, pending } = useGuardedSubmit();
  useSnapshot(); // the app always has the snapshot observed; the notice's re-check refetches it
  return (
    <>
      <WorldPausedNotice />
      <ChatInput channel="region" label="지역" />
      <button type="button" disabled={pending} onClick={() => submit({ action_id: 'rest' })}>
        행동
      </button>
    </>
  );
}

describe('WORLD_PAUSED (operator pause)', () => {
  it('shows one notice, disables actions and chat, and re-enables after 다시 확인', async () => {
    const user = userEvent.setup();
    const { Wrapper } = createWrapper();
    render(<Harness />, { wrapper: Wrapper });
    expect(screen.queryByRole('status')).toBeNull();

    mockAdmin.setPaused(true);
    await user.type(screen.getByLabelText('지역 채팅 입력'), '안녕{Enter}');
    expect(await screen.findAllByText(/운영자가 세계를 잠시 멈췄다/)).not.toHaveLength(0);
    expect(screen.getByRole('button', { name: '보내기' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '행동' })).toBeDisabled();
    // What was typed stays for after the resume.
    expect(screen.getByLabelText('지역 채팅 입력')).toHaveValue('안녕');

    mockAdmin.setPaused(false);
    await user.click(screen.getByRole('button', { name: '다시 확인' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '행동' })).toBeEnabled());
    expect(screen.queryByText(/운영자가 세계를 잠시 멈췄다/)).toBeNull();
    await user.click(screen.getByRole('button', { name: '보내기' }));
    await waitFor(() => expect(screen.getByLabelText('지역 채팅 입력')).toHaveValue(''));
  });

  it('is told by an action refusal as well', async () => {
    const user = userEvent.setup();
    const { Wrapper, queryClient } = createWrapper();
    render(<Harness />, { wrapper: Wrapper });
    // The action needs a loaded snapshot.
    await queryClient.prefetchQuery({
      queryKey: ['snapshot'],
      queryFn: () =>
        import('@/infrastructure/http/api').then((m) => m.createHttpApi('dev').getSnapshot()),
    });
    mockAdmin.setPaused(true);
    await user.click(screen.getByRole('button', { name: '행동' }));
    expect((await screen.findAllByRole('status'))[0]).toHaveTextContent(
      '운영자가 세계를 잠시 멈췄다',
    );
    expect(screen.getByRole('button', { name: '행동' })).toBeDisabled();
  });

  it('is told by the snapshot (clock_running false) before any action is refused', async () => {
    const user = userEvent.setup();
    const { Wrapper, queryClient } = createWrapper();
    render(<Harness />, { wrapper: Wrapper });
    mockAdmin.setPaused(true);
    await queryClient.prefetchQuery({
      queryKey: ['snapshot'],
      queryFn: () =>
        import('@/infrastructure/http/api').then((m) => m.createHttpApi('dev').getSnapshot()),
    });
    expect((await screen.findAllByRole('status'))[0]).toHaveTextContent(
      '운영자가 세계를 잠시 멈췄다',
    );
    expect(screen.getByRole('button', { name: '행동' })).toBeDisabled();
    expect(screen.getByRole('button', { name: '보내기' })).toBeDisabled();

    // 다시 확인 re-reads the snapshot: it still says paused, so nothing is re-enabled early.
    await user.click(screen.getByRole('button', { name: '다시 확인' }));
    expect(screen.getByRole('button', { name: '행동' })).toBeDisabled();

    mockAdmin.setPaused(false);
    await user.click(screen.getByRole('button', { name: '다시 확인' }));
    await waitFor(() => expect(screen.getByRole('button', { name: '행동' })).toBeEnabled());
  });

  it('reads a missing clock_running as running', async () => {
    const { Wrapper, queryClient } = createWrapper();
    render(<Harness />, { wrapper: Wrapper });
    await queryClient.prefetchQuery({
      queryKey: ['snapshot'],
      queryFn: () =>
        import('@/infrastructure/http/api').then((m) => m.createHttpApi('dev').getSnapshot()),
    });
    expect(screen.queryByRole('status')).toBeNull();
    expect(screen.getByRole('button', { name: '행동' })).toBeEnabled();
  });
});
