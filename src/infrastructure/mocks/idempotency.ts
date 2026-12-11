import type { ActionAccepted, ActionRejected } from '@/domain/actions';

export interface MockResponse {
  status: number;
  body: ActionAccepted | ActionRejected;
}

interface Entry {
  fingerprint: string;
  response: MockResponse;
}

/** Same key + same request replays the first response; same key + different request conflicts. */
export class Idempotency {
  private readonly entries = new Map<string, Entry>();

  /** Returns null for an unseen key; `{response}` for a replay; `{response: null}` for a conflict. */
  check(key: string, fingerprint: string): { response: MockResponse | null } | null {
    const entry = this.entries.get(key);
    if (!entry) return null;
    return { response: entry.fingerprint === fingerprint ? entry.response : null };
  }

  remember(key: string, fingerprint: string, response: MockResponse): void {
    this.entries.set(key, { fingerprint, response });
  }
}
