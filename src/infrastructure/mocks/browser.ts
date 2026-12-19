import { setupWorker } from 'msw/browser';
import type { RealtimeHandlers, RealtimePort } from '@/application/ports';
import type { WorldEvent } from '@/domain/events';
import { BattleStream } from './battle/BattleStream';
import type { ChatChannel } from '@/domain/chat';
import { mockAdmin } from './admin';
import { MockBattle, type MockLook } from './battle/MockBattle';
import { MockJointBattle } from './battle/MockJointBattle';
import { MOCK_PLAYERS } from './partyActions';
import { MockAccounts } from './accounts';
import { createHandlers, mockBattles, mockWorld } from './handlers';

/**
 * Browser mock mode (`pnpm dev:mock`, issue #295). Dev builds only: the single caller is behind
 * `import.meta.env.DEV && MODE === 'mock'` in `main.tsx`, so the bundler drops this whole module (and msw)
 * from the production build.
 */
/** Accounts of the browser mock: kept in local storage, so the stored session still works after a reload. */
export const browserAccounts = new MockAccounts(
  typeof localStorage === 'undefined' ? null : localStorage,
);

export async function startMockBrowser(): Promise<void> {
  const worker = setupWorker(...createHandlers(mockWorld, mockBattles, undefined, browserAccounts));
  await worker.start({ onUnhandledFrame: 'bypass', quiet: true });
}

/** Handlers of the running mock realtime, for the battle shortcut below. */
let liveHandlers: RealtimeHandlers | null = null;
let stopLivePolling: (() => void) | null = null;

/**
 * Stands in for the WebSocket: the mock world has no socket, so new world events are pushed to the
 * same handlers by polling `mockWorld.events` (same page, no network). Battle frames come from
 * `window.__mock.startBattle()`.
 */
export class MockRealtime implements RealtimePort {
  private last: number | null = null;
  private timer: ReturnType<typeof setInterval> | null = null;

  constructor(private readonly handlers: RealtimeHandlers) {}

  get resumeFrom(): number | null {
    return this.last;
  }

  seed(baseline: { seq: number }): void {
    this.last ??= baseline.seq;
  }

  connect(): void {
    liveHandlers = this.handlers;
    stopLivePolling = () => this.stop();
    this.handlers.onStatus('open');
    if (this.timer) clearInterval(this.timer);
    this.timer = setInterval(() => this.poll(), 500);
  }

  /** Polling off without a status change (the session was replaced; `connect()` starts it again). */
  stop(): void {
    if (this.timer) clearInterval(this.timer);
    this.timer = null;
  }

  close(): void {
    this.stop();
    if (liveHandlers === this.handlers) liveHandlers = null;
    this.handlers.onStatus('closed');
  }

  private poll(): void {
    const from = this.last ?? 0;
    const fresh: WorldEvent[] = mockWorld.events.filter((e) => e.seq > from);
    for (const e of fresh) {
      this.last = e.seq;
      this.handlers.onEvent(e);
    }
  }
}

/** Dev shortcuts on `window.__mock` for manual checks (mock world methods, e.g. `__mock.gainLevels(3)`). */
export interface MockDevTools {
  world: typeof mockWorld;
  /** The mock account server: `expireAll()` makes the stored session expire, `signupOpen`/`worldFull` close character creation. */
  accounts: MockAccounts;
  gainLevels(levels: number): boolean;
  growTamed(amount?: number): boolean;
  winBattle(): boolean;
  setProgress(level: number, gold: number): void;
  setSupplies(gold: number, food: number): void;
  /** Plays the mock battle (start → frames → end) through the live realtime handlers; `look` sets the player's job body and weapon overlay; `skirmish` puts it on the border war's field (`setting.front`). */
  startBattle(look?: MockLook, skirmish?: boolean): boolean;
  /** Plays a joint battle (D-188): this character plus `players - 1` party members on autopilot vs wolves; seeds the party so the members have names. */
  startJointBattle(players?: 2 | 3): boolean;
  /** The mock chat server (lines, blocks, reports, mutes). */
  chat: typeof mockAdmin.chat;
  /** Another player says something: stored in the mock and pushed as a `chat_message` frame. */
  pushChat(channel: ChatChannel, name: string, text: string): boolean;
  /** Plays what the server does when another tab takes the character: stops polling, status `replaced`. */
  replaceSession(): boolean;
}

export function installDevTools(): void {
  const tools: MockDevTools = {
    world: mockWorld,
    accounts: browserAccounts,
    gainLevels: (n) => mockWorld.gainLevels(n),
    growTamed: (n) => mockWorld.growTamed(n),
    winBattle: () => mockWorld.winBattle(),
    setProgress: (level, gold) => mockWorld.setProgress(level, gold),
    setSupplies: (gold, food) => mockWorld.setSupplies(gold, food),
    chat: mockAdmin.chat,
    pushChat: (channel, name, text) => {
      if (!liveHandlers?.onChat) return false;
      liveHandlers.onChat(mockAdmin.chat.receive(channel, { character_id: 12, name }, text));
      return true;
    },
    replaceSession: () => {
      if (!liveHandlers) return false;
      stopLivePolling?.();
      liveHandlers.onStatus('replaced');
      return true;
    },
    startJointBattle: (players = 3) => {
      if (!liveHandlers) return false;
      mockWorld.seedParty(players - 1);
      const snap = mockWorld.snapshot();
      const others = MOCK_PLAYERS.slice(0, players - 1);
      const stream = new BattleStream({
        battle: new MockJointBattle(
          9,
          [
            { character: snap.character.id, unit: 1, maxHp: 60, job: 'adventurer' },
            ...others.map((p, i) => ({
              character: p.id,
              unit: 2 + i,
              maxHp: 50,
              job: 'adventurer',
            })),
          ],
          snap.character.id,
        ),
        handlers: liveHandlers,
        baseline: { seq: snap.seq, state_version: snap.state_version },
      });
      mockBattles.add(stream.battle);
      stream.start();
      return true;
    },
    startBattle: (look, skirmish = false) => {
      if (!liveHandlers) return false;
      const snap = mockWorld.snapshot();
      const stream = new BattleStream({
        battle: new MockBattle(7, 1, 0, look),
        handlers: liveHandlers,
        baseline: { seq: snap.seq, state_version: snap.state_version },
      });
      if (skirmish) stream.battle.start.setting = { front: 'gray_gorge_front' };
      mockBattles.add(stream.battle);
      stream.start();
      return true;
    },
  };
  (window as unknown as { __mock: MockDevTools }).__mock = tools;
}
