import type {
  AdminPort,
  AdminSessionPort,
  ApiPort,
  AssetsPort,
  RealtimeFactory,
} from '@/application/ports';
import { createHttpAdmin } from '@/infrastructure/http/admin';
import { createAdminSession } from '@/infrastructure/http/adminSession';
import { createHttpApi } from '@/infrastructure/http/api';
import { createHttpAssets } from '@/infrastructure/http/assets';
import { GameSocket } from '@/infrastructure/realtime/GameSocket';

/** PHASE 0 has one fixed world (docs 13-server-architecture). */
const WORLD_ID = 'dev';

export interface Services {
  api: ApiPort;
  assets: AssetsPort;
  /** Operations screen (`/admin`): the token store and the calls that send it. */
  admin: AdminPort;
  adminSession: AdminSessionPort;
  createRealtime: RealtimeFactory;
}

/** Composition root: the only place that binds adapters to ports. */
export function createServices(): Services {
  // Opt-in to the compact `battle_delta` stream (server epic SRV-155, #275); the server sends full `battle_frame`s without it.
  const battle = import.meta.env.VITE_BATTLE_DELTA === '1' ? '?battle=delta' : '';
  const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/worlds/${WORLD_ID}/ws${battle}`;
  const api = createHttpApi(WORLD_ID);
  const adminSession = createAdminSession();
  return {
    api,
    assets: createHttpAssets(),
    admin: createHttpAdmin(adminSession),
    adminSession,
    createRealtime: (handlers) =>
      new GameSocket({ url: wsUrl, handlers, fetchSnapshot: () => api.getSnapshot() }),
  };
}
