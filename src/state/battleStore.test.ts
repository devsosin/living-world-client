import type { BattleFrame, BattleStartInfo } from '@/domain/battle';
import { createBattleStore } from './battleStore';

const start: BattleStartInfo = {
  battle_id: 7,
  map: { width: 24, height: 16 },
  tick_ms: 200,
  max_ticks: 150,
  units: [{ id: 1, side: 'allied', is_player: true, max_hp: 60, max_mp: 10 }],
};
const end = { battle_id: 7, tick: 42, result: { type: 'fled' as const }, tamed: [] };
const frame = (tick: number, battle_id = 7): BattleFrame => ({
  battle_id,
  tick,
  units: [{ id: 1, pos: [tick, 0], hp: 10, mp: 0, cd: [], state: 'moving' }],
  events: [],
});
const msg = (f: BattleFrame) => ({ kind: 'battle_frame' as const, ...f });

const snapshot12 = { kind: 'battle_snapshot' as const, start, frame: frame(12) };

function setup() {
  let t = 1000;
  const store = createBattleStore(() => t);
  return { store, s: () => store.getState(), at: (ms: number) => (t = ms) };
}

describe('battleStore', () => {
  it('keeps the last two frames in tick order', () => {
    const { s, at } = setup();
    s().startBattle(start);
    s().receive(msg(frame(1)));
    at(1200);
    s().receive(msg(frame(2)));
    expect(s().previous?.tick).toBe(1);
    expect(s().current?.tick).toBe(2);
    expect(s().receivedAt).toBe(1200);
    expect(s().phase).toBe('active');
  });

  it('ignores old, duplicate, foreign and pre-start frames', () => {
    const { s } = setup();
    s().receive(msg(frame(1))); // no battle yet
    expect(s().current).toBeNull();
    s().startBattle(start);
    s().receive(msg(frame(5)));
    s().receive(msg(frame(4)));
    s().receive(msg(frame(5)));
    s().receive(msg(frame(9, 99)));
    expect(s().current?.tick).toBe(5);
    expect(s().previous).toBeNull();
  });

  it('a snapshot resyncs: replaces start and frame, drops interpolation, even when it begins the battle', () => {
    const { s } = setup();
    s().receive(snapshot12); // missed the start event (reconnect)
    expect(s().phase).toBe('active');
    expect(s().start?.battle_id).toBe(7);
    expect(s().current?.tick).toBe(12);
    s().receive(msg(frame(13)));
    s().receive({ kind: 'battle_snapshot', start, frame: frame(20) });
    expect(s().current?.tick).toBe(20);
    expect(s().previous).toBeNull();
    s().receive({ kind: 'battle_snapshot', start, frame: frame(8) }); // older: ignored
    expect(s().current?.tick).toBe(20);
  });

  it('a repeated battle_started (resume replay) keeps the frames', () => {
    const { s } = setup();
    s().startBattle(start);
    s().receive(msg(frame(3)));
    s().startBattle(start);
    expect(s().current?.tick).toBe(3);
  });

  it('ends: keeps the last frame and result, then drops late frames of that battle', () => {
    const { s } = setup();
    s().startBattle(start);
    s().receive(msg(frame(3)));
    s().endBattle(end);
    expect(s().phase).toBe('ended');
    expect(s().end?.result.type).toBe('fled');
    expect(s().current?.tick).toBe(3);
    s().receive(msg(frame(4)));
    s().receive(snapshot12);
    expect(s().current?.tick).toBe(3);
    expect(s().phase).toBe('ended');
    s().clear();
    expect(s().phase).toBe('idle');
    expect(s().current).toBeNull();
  });

  it('collects tame attempts from frames and keeps the tamed list in the result', () => {
    const { s } = setup();
    s().startBattle(start);
    const tame = (tick: number, success: boolean): BattleFrame => ({
      ...frame(tick),
      events: [{ type: 'tame_attempted', unit: 1, target: 2, success }],
    });
    s().receive(msg(tame(3, false)));
    s().receive(msg(frame(4)));
    s().receive(msg(tame(5, true)));
    s().receive(msg(tame(5, false))); // duplicate tick: dropped
    expect(s().tameAttempts).toEqual([
      { tick: 3, unit: 1, target: 2, success: false },
      { tick: 5, unit: 1, target: 2, success: true },
    ]);
    const tamed = [{ id: 2, species: 'wolf', hp: 18, max_hp: 40 }];
    s().endBattle({
      ...end,
      result: { type: 'victory', experience: 0, gold: 0, drops: [] },
      tamed,
    });
    expect(s().end?.tamed).toEqual(tamed);
    expect(s().tameAttempts).toHaveLength(2);
    s().clear();
    expect(s().tameAttempts).toEqual([]);
  });

  it('a snapshot restarts the attempt list from its own frame', () => {
    const { s } = setup();
    s().startBattle(start);
    s().receive(
      msg({
        ...frame(2),
        events: [{ type: 'tame_attempted', unit: 1, target: 2, success: false }],
      }),
    );
    s().receive({ kind: 'battle_snapshot', start, frame: frame(9) });
    expect(s().tameAttempts).toEqual([]);
  });

  it('ignores the end of another battle while one is active', () => {
    const { s } = setup();
    s().startBattle(start);
    s().endBattle({ ...end, battle_id: 3 });
    expect(s().phase).toBe('active');
  });
});
