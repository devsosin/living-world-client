import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { mockAdmin } from '@/infrastructure/mocks/admin';
import { mockBattles, mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { battleStore } from '@/state/battleStore';
import { uiStore } from '@/state/uiStore';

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

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(async () => {
  cleanup();
  await settleRequests();
  server.resetHandlers();
  mockWorld.reset();
  mockAdmin.reset();
  mockBattles.clear();
  battleStore.getState().reset();
  uiStore.setState(uiStore.getInitialState());
});
afterAll(async () => {
  await settleRequests();
  server.close();
});
