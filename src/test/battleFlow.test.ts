import { QueryClient } from '@tanstack/react-query';
import { afterEach, beforeEach } from 'vitest';
import { ApiError } from '@/application/errors';
import { createHttpApi } from '@/infrastructure/http/api';
import { decodeServerMessage } from '@/infrastructure/realtime/decode';
import { createBattleStore } from '@/state/battleStore';
import { createRealtimeHandlers } from '@/ui/hooks/realtimeHandlers';
import { SNAPSHOT_KEY } from '@/ui/hooks/useSnapshot';
import type { WorldEvent } from '@/domain/events';
import { mockBattles } from '@/infrastructure/mocks/handlers';
import { BattleStream } from '@/infrastructure/mocks/battle/BattleStream';
import { battleFixtures, fixtureWireMessages } from '@/infrastructure/mocks/battle/fixtures';

function setup() {
  const queryClient = new QueryClient();
  const store = createBattleStore(() => 0);
  const logged: WorldEvent[] = [];
  const handlers = createRealtimeHandlers({
    queryClient,
    sink: (e) => logged.push(e),
    setConnection: () => {},
    battleStore: store,
  });
  const stream = new BattleStream({ handlers, baseline: { seq: 50, state_version: 1249 } });
  mockBattles.add(stream.battle);
  return { queryClient, store, logged, handlers, stream };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('mock battle stream → handlers → battle store', () => {
  it('start → frames → end reaches the store; only start/end consume seq', async () => {
    const t = setup();
    const refetch = vi.spyOn(t.queryClient, 'invalidateQueries');
    t.stream.start();
    expect(t.store.getState().phase).toBe('active');
    expect(t.store.getState().start?.battle_id).toBe(7);

    vi.advanceTimersByTime(200 * 3);
    expect(t.store.getState().current?.tick).toBe(3);
    expect(t.store.getState().previous?.tick).toBe(2);
    // frames: no world event, no snapshot refetch, no seq
    expect(t.logged.map((e) => [e.kind, e.seq, e.state_version])).toEqual([
      ['battle_started', 51, 1250],
    ]);
    expect(refetch).toHaveBeenCalledTimes(1);

    await vi.advanceTimersByTimeAsync(200 * 200);
    expect(t.stream.running).toBe(false);
    expect(t.store.getState().phase).toBe('ended');
    expect(t.store.getState().end?.result.type).toBeDefined();
    expect(t.logged.map((e) => [e.kind, e.seq, e.state_version])).toEqual([
      ['battle_started', 51, 1250],
      ['battle_ended', 52, 1251],
    ]);
    // the end triggers a world snapshot refetch (start + end only)
    expect(refetch).toHaveBeenCalledTimes(2);
    expect(refetch).toHaveBeenLastCalledWith({ queryKey: SNAPSHOT_KEY }, { cancelRefetch: false });
  });

  it('reconnect mid-battle: a snapshot resyncs the store', () => {
    const t = setup();
    t.stream.start();
    vi.advanceTimersByTime(200 * 5);
    const fresh = createBattleStore(() => 0); // a reloaded page: empty store
    const handlers = createRealtimeHandlers({
      queryClient: t.queryClient,
      sink: () => {},
      setConnection: () => {},
      battleStore: fresh,
    });
    const reconnected = new BattleStream({ handlers, battle: t.stream.battle });
    reconnected.sendSnapshot();
    expect(fresh.getState().phase).toBe('active');
    expect(fresh.getState().current?.tick).toBe(5);
    expect(fresh.getState().previous).toBeNull();
    reconnected.tick();
    expect(fresh.getState().current?.tick).toBe(6);
  });

  it('server fixtures replay through decode into the store', () => {
    const t = setup();
    for (const wire of fixtureWireMessages()) {
      const m = decodeServerMessage(wire);
      if (m.type === 'event') t.handlers.onEvent(m.event);
      if (m.type === 'battle') t.handlers.onBattle?.(m.message);
    }
    expect(t.store.getState()).toMatchObject({ phase: 'ended' });
    expect(t.store.getState().current?.tick).toBe(12);
    expect(t.store.getState().end?.result).toEqual(battleFixtures.ended.payload.result);
  });
});

describe('battle input over the action API', () => {
  it('sends battle_id with the input; a rejection surfaces the server code', async () => {
    vi.useRealTimers();
    const t = setup();
    const api = createHttpApi('dev');
    const ok = await api.submitBattleInput(7, { action_id: 'move_unit', to: { x: 3, y: 3 } });
    expect(ok).toEqual({ battle_id: 7, applied_tick: 1 });
    const err = await api
      .submitBattleInput(7, { action_id: 'tame', target_id: 2 })
      .catch((e: unknown) => e);
    expect(err).toBeInstanceOf(ApiError);
    expect(err).toMatchObject({ status: 422, code: 'OUT_OF_RANGE' });
    expect((err as ApiError).isStale).toBe(false);
    const gone = await api
      .submitBattleInput(99, { action_id: 'set_auto' })
      .catch((e: unknown) => e);
    expect(gone).toMatchObject({ status: 404, code: 'BATTLE_NOT_FOUND' });
    // inputs never touch the store: nothing changes until a frame arrives
    expect(t.store.getState().current).toBeNull();
  });
});
