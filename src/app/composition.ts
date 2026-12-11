import type { ApiPort, RealtimeFactory } from '@/application/ports';
import { httpApi } from '@/infrastructure/http/api';
import { GameSocket } from '@/infrastructure/realtime/GameSocket';

export interface Services {
  api: ApiPort;
  createRealtime: RealtimeFactory;
}

/** Composition root: the only place that binds adapters to ports. */
export function createServices(): Services {
  const wsUrl = `${location.protocol === 'https:' ? 'wss' : 'ws'}://${location.host}/ws`;
  return {
    api: httpApi,
    createRealtime: (handlers) => new GameSocket(wsUrl, handlers),
  };
}
