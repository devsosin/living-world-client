import { createServices, type Services } from './composition';
import { installDevTools, MockRealtime, startMockBrowser } from '@/infrastructure/mocks/browser';

/** `pnpm dev:mock`: the real HTTP adapters, answered by the MSW service worker, and a mock realtime. Dev builds only. */
export async function createMockServices(): Promise<Services> {
  await startMockBrowser();
  installDevTools();
  return { ...createServices(true), createRealtime: (handlers) => new MockRealtime(handlers) };
}
