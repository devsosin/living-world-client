import type { ApiPort } from '@/application/ports';

/** HTTPS action client. The server owns all state; this only sends intents. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
  ) {
    super(message);
    this.name = 'ApiError';
  }
}

export async function apiFetch<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`/api${path}`, {
    credentials: 'same-origin',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) throw new ApiError(res.status, res.statusText);
  return (await res.json()) as T;
}

/** `ApiPort` implementation over `fetch`. */
export const httpApi: ApiPort = { request: apiFetch };
