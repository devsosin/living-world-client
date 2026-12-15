import type { ApiPort, AssetsPort, RealtimeFactory } from '@/application/ports';
import { createHttpApi } from '@/infrastructure/http/api';
import { createHttpAssets } from '@/infrastructure/http/assets';
import { GameSocket } from '@/infrastructure/realtime/GameSocket';

/** PHASE 0 has one fixed world (docs 13-server-architecture). */
const WORLD_ID = 'dev';

export interface Services {
  api: ApiPort;
  assets: AssetsPort;
  createRealtime: RealtimeFactory;
}

/** Composition root: the only place that binds adapters to ports. */
export function createServices(): Services {
  const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/worlds/${WORLD_ID}/ws`;
  const api = createHttpApi(WORLD_ID);
  return {
    api,
    assets: createHttpAssets(),
    createRealtime: (handlers) =>
      new GameSocket({ url: wsUrl, handlers, fetchSnapshot: () => api.getSnapshot() }),
  };
}
