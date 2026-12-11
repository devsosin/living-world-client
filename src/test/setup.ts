import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterAll, afterEach, beforeAll } from 'vitest';
import { mockWorld } from '@/infrastructure/mocks/handlers';
import { server } from '@/infrastructure/mocks/server';
import { uiStore } from '@/state/uiStore';

beforeAll(() => server.listen({ onUnhandledFrame: 'error' }));
afterEach(() => {
  cleanup();
  server.resetHandlers();
  mockWorld.reset();
  uiStore.setState(uiStore.getInitialState());
});
afterAll(() => server.close());
