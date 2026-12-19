import '@testing-library/jest-dom/vitest';
import { cleanup, configure } from '@testing-library/react';
import { afterAll, afterEach, beforeAll, vi } from 'vitest';
import { mockAccounts } from '@/infrastructure/mocks/accounts';
import { mockAdmin } from '@/infrastructure/mocks/admin';
import { mockBattles, mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { battleLogStore } from '@/state/battleLogStore';
import { battleStore } from '@/state/battleStore';
import { formationStore } from '@/state/formationStore';
import { chatStore } from '@/state/chatStore';
import { worldPauseStore } from '@/state/worldPauseStore';
import { guideStore } from '@/state/guideStore';
import { uiStore } from '@/state/uiStore';

// Screens are lazy chunks in production; tests get them synchronously (see syncScreens.tsx).
vi.mock('@/ui/layout/lazyScreens', () => import('@/test/syncScreens'));

/**
 * `findBy*`/`waitFor` give up after 1 s by default. Idle, the slowest first render takes ~0.2 s, but the full run
 * starts one jsdom worker per core and a busy host (other containers, parallel tasks) slows it 5x or more, so a
 * correct test timed out on a different file each run (CLT-356). The ceiling only matters when something is
 * really missing; passing tests do not wait longer.
 */
configure({ asyncUtilTimeout: 5000 });

/**
 * Requests still in flight when a test ends (a refetch the test did not wait for) used to be answered after
 * `mockWorld.reset()` / `server.close()`, which surfaced as a rare unhandled error in a later test or at teardown.
 * Count them so the teardown lets them finish first.
 */
const inFlight = new Set<string>();
server.events.on('request:start', ({ requestId }) => inFlight.add(requestId));
server.events.on('request:end', ({ requestId }) => inFlight.delete(requestId));
server.events.on('unhandledException', ({ requestId }) => inFlight.delete(requestId));

async function settleRequests(timeoutMs = 2000) {
  const until = Date.now() + timeoutMs;
  while (inFlight.size > 0 && Date.now() < until) await new Promise((r) => setTimeout(r, 5));
  inFlight.clear();
}

// jsdom has no layout: scrolling a node into view is a no-op there.
if (typeof Element !== 'undefined') Element.prototype.scrollIntoView ??= () => {};

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(async () => {
  cleanup();
  await settleRequests();
  server.resetHandlers();
  mockWorld.reset();
  mockAdmin.reset();
  mockAccounts.reset();
  mockBattles.clear();
  battleStore.getState().reset();
  uiStore.setState(uiStore.getInitialState());
  battleLogStore.setState(battleLogStore.getInitialState());
  formationStore.setState(formationStore.getInitialState());
  guideStore.setState(guideStore.getInitialState());
  chatStore.setState(chatStore.getInitialState());
  worldPauseStore.setState(worldPauseStore.getInitialState());
  // Persisted UI state (guide progress, dismissed dungeon outcome) must not carry over between tests.
  globalThis.localStorage?.clear();
});
afterAll(async () => {
  await settleRequests();
  server.close();
});
