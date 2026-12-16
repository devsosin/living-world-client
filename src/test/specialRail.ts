import { discoveryFixtures } from '@/infrastructure/mocks/discovery';
import { mockWorld } from '@/infrastructure/mocks/handlers';

/** Resets the shared mock world and marks one special action, so the action rail has something to show. */
export function resetWithSpecialAction(): void {
  mockWorld.reset();
  mockWorld.offerSpecialAction(discoveryFixtures.trailReached[0] as never);
}
