import { act, render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { createWrapper } from '@/test/queryWrapper';
import { StatusBar } from '@/ui/features/character/StatusBar';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';

describe('이동 취소 (CLT-374)', () => {
  beforeEach(() => mockWorld.reset());

  it('the status bar button is the one cancel; it stops the move once the server confirms', async () => {
    const { Wrapper, queryClient } = createWrapper();
    render(<StatusBar />, { wrapper: Wrapper });
    const bar = await screen.findByRole('banner', { name: '상태 바' });
    expect(within(bar).queryByRole('button', { name: '이동 취소' })).toBeNull();
    mockWorld.submit({
      action_id: 'move_to_location',
      target_id: 'north_forest',
      expected_state_version: mockWorld.snapshot().state_version,
      idempotency_key: 'cancel-test',
    });
    await act(() => queryClient.invalidateQueries({ queryKey: SNAPSHOT_KEY }));
    await userEvent.setup().click(await within(bar).findByRole('button', { name: '이동 취소' }));
    await waitFor(() => expect(mockWorld.snapshot().movement).toBeNull());
    await waitFor(() => expect(within(bar).queryByRole('button', { name: '이동 취소' })).toBeNull());
  });
});
