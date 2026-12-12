import { renderHook, waitFor, act } from '@testing-library/react';
import { http, HttpResponse } from 'msw';
import { createWrapper } from '@/test/queryWrapper';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useSubmitAction } from '@/ui/hooks/useSubmitAction';

function setup() {
  const { Wrapper, queryClient } = createWrapper();
  const hook = renderHook(() => ({ snapshot: useSnapshot(), submit: useSubmitAction() }), {
    wrapper: Wrapper,
  });
  return { ...hook, queryClient };
}

describe('useSnapshot / useSubmitAction', () => {
  it('loads the snapshot, submits a move and shows the refetched state', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.snapshot.data).toBeDefined());
    expect(result.current.snapshot.data?.movement).toBeNull();

    act(() =>
      result.current.submit.mutate({ action_id: 'move_to_location', target_id: 'north_forest' }),
    );
    await waitFor(() => expect(result.current.snapshot.data?.movement?.to).toBe('north_forest'));
    expect(result.current.submit.data?.real_duration_seconds).toBe(1500);
  });

  it('does not change game state before the server answers (no optimistic update)', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.snapshot.data).toBeDefined());
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    server.use(
      http.post('/api/worlds/dev/actions', async () => {
        await gate;
        return HttpResponse.json(
          { status: 'rejected', code: 'NOT_ADJACENT', message: 'x', state_version: 1 },
          { status: 422 },
        );
      }),
    );
    act(() =>
      result.current.submit.mutate({ action_id: 'move_to_location', target_id: 'north_forest' }),
    );
    await waitFor(() => expect(result.current.submit.isPending).toBe(true));
    expect(result.current.snapshot.data?.movement).toBeNull();
    release();
    await waitFor(() => expect(result.current.submit.isError).toBe(true));
    expect(result.current.snapshot.data?.movement).toBeNull();
  });

  it('on 409 refetches the latest snapshot', async () => {
    const { result } = setup();
    await waitFor(() => expect(result.current.snapshot.data?.state_version).toBe(1));
    // The server moves on behind the client's back (e.g. another tab).
    mockWorld.submit({
      action_id: 'move_to_location',
      target_id: 'north_forest',
      expected_state_version: 1,
      idempotency_key: 'other',
    });

    act(() => result.current.submit.mutate({ action_id: 'cancel_move' }));
    await waitFor(() => expect(result.current.submit.isError).toBe(true));
    expect(result.current.submit.error).toMatchObject({ status: 409, code: 'STALE_STATE_VERSION' });
    await waitFor(() => expect(result.current.snapshot.data?.state_version).toBe(2));
    expect(result.current.snapshot.data?.movement).not.toBeNull();
  });
});
