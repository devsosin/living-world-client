import { battleFixtures } from '@/infrastructure/mocks/battle/fixtures';
import type { RealtimeHandlers } from '@/application/ports';
import type { WorldEvent } from '@/domain/events';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { ConnectionStatus } from '@/domain/types';
import { GameSocket, type SocketLike } from './GameSocket';

class FakeSocket implements SocketLike {
  onopen: (() => void) | null = null;
  onmessage: ((e: { data: unknown }) => void) | null = null;
  onclose: ((e?: { code?: number }) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: unknown[] = [];
  send(data: string) {
    this.sent.push(JSON.parse(data));
  }
  close() {}
  open() {
    this.onopen?.();
  }
  push(msg: unknown) {
    this.onmessage?.({ data: typeof msg === 'string' ? msg : JSON.stringify(msg) });
  }
  drop(code?: number) {
    this.onclose?.(code === undefined ? undefined : { code });
  }
}

const ev = (seq: number) => ({
  seq,
  kind: 'move_completed',
  payload: { location: 'gate' },
  state_version: seq + 10,
  text: `e${seq}`,
});

const snap = (seq: number) =>
  ({
    seq,
    state_version: seq + 10,
    clock: { game_time_seconds: 0, time_scale: 6 },
    map: { locations: [] },
    character: { position: { type: 'at_node', location: 'gate' } },
    army: { units: [] },
    tactic: 'balanced',
    available_actions: [],
  }) as unknown as WorldSnapshot;

function setup(fetchSnapshot: () => Promise<WorldSnapshot> = () => Promise.resolve(snap(50))) {
  const sockets: FakeSocket[] = [];
  const events: WorldEvent[] = [];
  const snapshots: WorldSnapshot[] = [];
  const battle: unknown[] = [];
  const chats: unknown[] = [];
  const statuses: ConnectionStatus[] = [];
  const handlers: RealtimeHandlers = {
    onEvent: (e) => events.push(e),
    onSnapshot: (s) => snapshots.push(s),
    onStatus: (s) => statuses.push(s),
    onBattle: (m) => battle.push(m),
    onChat: (m) => chats.push(m),
  };
  const socket = new GameSocket({
    url: 'ws://x/ws',
    handlers,
    fetchSnapshot,
    createSocket: () => {
      const s = new FakeSocket();
      sockets.push(s);
      return s;
    },
  });
  return { socket, sockets, events, snapshots, battle, chats, statuses };
}

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('GameSocket', () => {
  it('goes connecting → open and delivers events in order', () => {
    const t = setup();
    t.socket.connect();
    t.sockets[0]!.open();
    t.sockets[0]!.push(ev(1));
    t.sockets[0]!.push(ev(2));
    expect(t.statuses).toEqual(['connecting', 'open']);
    expect(t.events.map((e) => e.seq)).toEqual([1, 2]);
    expect(t.socket.resumeFrom).toBe(2);
  });

  it('checks the first event against a seeded baseline', async () => {
    const t = setup(() => Promise.resolve(snap(50)));
    t.socket.seed({ seq: 5, state_version: 15 });
    t.socket.connect();
    t.sockets[0]!.open();
    expect(t.sockets[0]!.sent).toEqual([{ type: 'resume', resume_from: 5 }]);
    t.sockets[0]!.push(ev(5)); // already in the snapshot
    t.sockets[0]!.push(ev(6));
    expect(t.events.map((e) => e.seq)).toEqual([6]);
    t.sockets[0]!.push(ev(9)); // gap against the baseline
    await vi.advanceTimersByTimeAsync(0);
    expect(t.snapshots).toHaveLength(1);
  });

  it('drops a duplicate seq: the handler runs once', () => {
    const t = setup();
    t.socket.connect();
    t.sockets[0]!.open();
    t.sockets[0]!.push(ev(1));
    t.sockets[0]!.push(ev(1));
    expect(t.events).toHaveLength(1);
  });

  describe('session replaced (another tab/device took the character)', () => {
    const replacedFrame = { kind: 'session_replaced', payload: { code: 'SESSION_REPLACED' } };

    it.each([
      ['the session_replaced frame', (s: FakeSocket) => s.push(replacedFrame)],
      ['close code 4001', (s: FakeSocket) => s.drop(4001)],
    ])('%s stops auto-reconnect; connect() resumes from the last seq', (_, trigger) => {
      const t = setup();
      t.socket.connect();
      t.sockets[0]!.open();
      t.sockets[0]!.push(ev(5));
      trigger(t.sockets[0]!);
      expect(t.statuses.at(-1)).toBe('replaced');
      vi.advanceTimersByTime(60_000);
      expect(t.sockets).toHaveLength(1);
      // A close following the frame must not revive the old socket's retry.
      t.sockets[0]!.drop(4001);
      vi.advanceTimersByTime(60_000);
      expect(t.sockets).toHaveLength(1);
      expect(t.statuses.filter((s) => s === 'reconnecting')).toHaveLength(0);

      t.socket.connect(); // the user's "여기서 다시 접속"
      expect(t.sockets).toHaveLength(2);
      t.sockets[1]!.open();
      expect(t.sockets[1]!.sent).toEqual([{ type: 'resume', resume_from: 5 }]);
      expect(t.statuses.at(-1)).toBe('open');
    });

    it('a normal abnormal close (1006) still auto-reconnects with resume_from', () => {
      const t = setup();
      t.socket.connect();
      t.sockets[0]!.open();
      t.sockets[0]!.push(ev(7));
      t.sockets[0]!.drop(1006);
      expect(t.statuses.at(-1)).toBe('reconnecting');
      vi.advanceTimersByTime(500);
      t.sockets[1]!.open();
      expect(t.sockets[1]!.sent).toEqual([{ type: 'resume', resume_from: 7 }]);
    });
  });

  it('reconnects with backoff and sends resume_from the last seq', () => {
    const t = setup();
    t.socket.connect();
    t.sockets[0]!.open();
    t.sockets[0]!.push(ev(5));
    t.sockets[0]!.drop();
    expect(t.statuses.at(-1)).toBe('reconnecting');
    vi.advanceTimersByTime(499);
    expect(t.sockets).toHaveLength(1);
    vi.advanceTimersByTime(1);
    expect(t.sockets).toHaveLength(2);
    t.sockets[1]!.drop(); // failed attempt: next delay doubles
    vi.advanceTimersByTime(999);
    expect(t.sockets).toHaveLength(2);
    vi.advanceTimersByTime(1);
    expect(t.sockets).toHaveLength(3);
    t.sockets[2]!.open();
    expect(t.sockets[2]!.sent).toEqual([{ type: 'resume', resume_from: 5 }]);
    t.sockets[2]!.push(ev(5)); // replayed overlap
    t.sockets[2]!.push(ev(6));
    expect(t.events.map((e) => e.seq)).toEqual([5, 6]);
  });

  it('does not send resume before any event, and resets backoff after open', () => {
    const t = setup();
    t.socket.connect();
    t.sockets[0]!.open();
    expect(t.sockets[0]!.sent).toEqual([]);
    t.sockets[0]!.drop();
    vi.advanceTimersByTime(500);
    t.sockets[1]!.open();
    t.sockets[1]!.drop();
    vi.advanceTimersByTime(500);
    expect(t.sockets).toHaveLength(3);
  });

  it('caps the backoff at 30 s', () => {
    const t = setup();
    t.socket.connect();
    for (let i = 0; i < 12; i++) {
      t.sockets.at(-1)!.drop();
      vi.advanceTimersByTime(30_000);
    }
    const n = t.sockets.length;
    t.sockets.at(-1)!.drop();
    vi.advanceTimersByTime(30_000);
    expect(t.sockets).toHaveLength(n + 1);
  });

  it('refetches a snapshot on a seq gap, then continues after it', async () => {
    const t = setup(() => Promise.resolve(snap(50)));
    t.socket.connect();
    t.sockets[0]!.open();
    t.sockets[0]!.push(ev(1));
    t.sockets[0]!.push(ev(40)); // gap
    t.sockets[0]!.push(ev(51)); // arrives during resync, held
    await vi.advanceTimersByTimeAsync(0);
    expect(t.snapshots.map((s) => s.seq)).toEqual([50]);
    expect(t.events.map((e) => e.seq)).toEqual([1, 51]);
    expect(t.socket.resumeFrom).toBe(51);
  });

  it('adopts a server snapshot message and resumes from its seq', () => {
    const t = setup();
    t.socket.connect();
    t.sockets[0]!.open();
    t.sockets[0]!.push({ kind: 'snapshot', payload: snap(30) });
    t.sockets[0]!.push(ev(31));
    expect(t.snapshots).toHaveLength(1);
    expect(t.events.map((e) => e.seq)).toEqual([31]);
  });

  it('falls back to reconnect when the snapshot refetch fails', async () => {
    const t = setup(() => Promise.reject(new Error('down')));
    t.socket.connect();
    t.sockets[0]!.open();
    t.sockets[0]!.push(ev(1));
    t.sockets[0]!.push(ev(9));
    await vi.advanceTimersByTimeAsync(0);
    expect(t.events.map((e) => e.seq)).toEqual([1]);
    // the next event is judged again (gap → another refetch), nothing is stuck
    t.sockets[0]!.push(ev(2));
    expect(t.events.map((e) => e.seq)).toEqual([1, 2]);
  });

  it('routes battle frames separately, without touching seq', () => {
    const t = setup();
    t.socket.connect();
    t.sockets[0]!.open();
    t.sockets[0]!.push(ev(1));
    t.sockets[0]!.push({ kind: 'battle_frame', battle_id: 7, tick: 12, units: [], events: [] });
    t.sockets[0]!.push(battleFixtures.snapshot);
    t.sockets[0]!.push({ kind: 'battle_snapshot', start: {}, frame: {} }); // malformed: dropped
    t.sockets[0]!.push(ev(2));
    expect(t.battle).toHaveLength(2);
    expect(t.events.map((e) => e.seq)).toEqual([1, 2]);
  });

  it('ignores malformed and unknown frames', () => {
    const t = setup();
    t.socket.connect();
    t.sockets[0]!.open();
    t.sockets[0]!.push('not json');
    t.sockets[0]!.push({ kind: 'mystery', seq: 1 });
    t.sockets[0]!.push({ ...ev(1), seq: 'x' });
    t.sockets[0]!.push({ kind: 'move_completed', seq: 1 });
    expect(t.events).toEqual([]);
    expect(t.battle).toEqual([]);
  });

  it('close() stops reconnecting and reports closed', () => {
    const t = setup();
    t.socket.connect();
    t.sockets[0]!.open();
    t.socket.close();
    vi.advanceTimersByTime(60_000);
    expect(t.sockets).toHaveLength(1);
    expect(t.statuses.at(-1)).toBe('closed');
  });
});

describe('GameSocket nearby_updated', () => {
  const nearby = {
    kind: 'nearby_updated',
    payload: { radius_km: 3.5, entries: [], as_of_seconds: 100 },
  };

  it('goes to onNearby without touching seq or the resume point', () => {
    const t = setup();
    const got: unknown[] = [];
    (t.socket as unknown as { options: { handlers: RealtimeHandlers } }).options.handlers.onNearby =
      (n) => got.push(n);
    t.socket.connect();
    t.sockets[0]!.open();
    t.sockets[0]!.push(ev(1));
    t.sockets[0]!.push(nearby);
    t.sockets[0]!.push(ev(2)); // no gap: the nearby frame took no seq
    expect(got).toHaveLength(1);
    expect(t.socket.resumeFrom).toBe(2);
    expect(t.events.map((e) => e.seq)).toEqual([1, 2]);
  });

  it('is delivered even while a resync holds events', async () => {
    let release: (s: WorldSnapshot) => void = () => {};
    const t = setup(() => new Promise((r) => (release = r)));
    const got: unknown[] = [];
    (t.socket as unknown as { options: { handlers: RealtimeHandlers } }).options.handlers.onNearby =
      (n) => got.push(n);
    t.socket.seed({ seq: 1, state_version: 11 });
    t.socket.connect();
    t.sockets[0]!.open();
    t.sockets[0]!.push(ev(5)); // gap → resync starts
    t.sockets[0]!.push(nearby);
    expect(got).toHaveLength(1);
    release(snap(5));
    await vi.advanceTimersByTimeAsync(0);
  });
});

describe('GameSocket session token', () => {
  it('puts the token in the bearer subprotocol, not the URL, and rereads it on every connect', () => {
    const calls: unknown[][] = [];
    class Ws extends FakeSocket {
      constructor(...args: unknown[]) {
        super();
        calls.push(args);
      }
    }
    vi.stubGlobal('WebSocket', Ws);
    let token: string | null = 't1';
    const socket = new GameSocket({
      url: 'ws://x/ws',
      handlers: { onEvent() {}, onSnapshot() {}, onStatus() {} },
      fetchSnapshot: () => Promise.reject(new Error('unused')),
      getToken: () => token,
    });
    socket.connect();
    socket.close();
    token = null;
    socket.connect();
    socket.close();
    vi.unstubAllGlobals();
    expect(calls).toEqual([['ws://x/ws', ['bearer.t1']], ['ws://x/ws']]);
  });
});

describe('GameSocket chat_message', () => {
  it('goes to onChat outside the seq line (no gap check, resume point unchanged)', () => {
    const t = setup();
    t.socket.connect();
    t.sockets[0]!.open();
    t.sockets[0]!.push(ev(1));
    const message = {
      id: 5,
      channel: 'region',
      sender: { character_id: 11, name: '미라' },
      text: '안녕',
      sent_at_ms: 1,
    };
    t.sockets[0]!.push({ kind: 'chat_message', payload: message });
    t.sockets[0]!.push(ev(2));
    expect(t.chats).toEqual([message]);
    expect(t.events.map((e) => e.seq)).toEqual([1, 2]);
    expect(t.socket.resumeFrom).toBe(2);
  });
});
