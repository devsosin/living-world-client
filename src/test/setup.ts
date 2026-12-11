import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { mockBattles, mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { battleStore } from '@/state/battleStore';
import { uiStore } from '@/state/uiStore';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  mockWorld.reset();
  mockBattles.clear();
  battleStore.getState().clear();
  uiStore.setState(uiStore.getInitialState());
});
afterAll(() => server.close());
