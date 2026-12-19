import type {
  AccountPort,
  AdminPort,
  AdminSessionPort,
  ApiPort,
  AssetsPort,
  PlayerSessionPort,
  RealtimeFactory,
} from '@/application/ports';
import { createHttpAccount } from '@/infrastructure/http/account';
import { createPlayerSession } from '@/infrastructure/http/playerSession';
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
  /** Account entry (guest account, recovery code, character creation); null = the server's pre-account contract, straight into the world. */
  accounts: { account: AccountPort; session: PlayerSessionPort } | null;
}

/**
 * Off by default: a server that still serves the owner's pre-account character (`play/`) must not be
 * put behind a sign-up. Switch on with `VITE_ACCOUNTS=1` once that character is bound to an account.
 */
const ACCOUNTS_ON = import.meta.env.VITE_ACCOUNTS === '1';

/** Composition root: the only place that binds adapters to ports. */
export function createServices(accounts: boolean = ACCOUNTS_ON): Services {
  // Opt-in to the compact `battle_delta` stream (server epic SRV-155, #275); the server sends full `battle_frame`s without it.
  const battle = import.meta.env.VITE_BATTLE_DELTA === '1' ? '?battle=delta' : '';
  const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/api/worlds/${WORLD_ID}/ws${battle}`;
  const session = createPlayerSession();
  const api = createHttpApi(WORLD_ID, accounts ? session : undefined);
  const adminSession = createAdminSession();
  return {
    api,
    assets: createHttpAssets(),
    admin: createHttpAdmin(adminSession),
    adminSession,
    createRealtime: (handlers) =>
      new GameSocket({
        url: wsUrl,
        handlers,
        fetchSnapshot: () => api.getSnapshot(),
        getToken: accounts ? session.getToken : undefined,
      }),
    accounts: accounts ? { account: createHttpAccount(session), session } : null,
  };
}
