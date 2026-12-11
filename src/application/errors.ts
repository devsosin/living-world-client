import type { ActionRejected } from '@/domain/actions';

/** A non-2xx response or an unreadable body. `code`/`stateVersion` come from `ActionRejected` when present. */
export class ApiError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code: string | null = null,
    readonly stateVersion: number | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
  }

  static fromRejection(status: number, body: ActionRejected): ApiError {
    return new ApiError(status, body.message, body.code, body.state_version);
  }

  /** `expected_state_version` mismatch: refetch the snapshot, do not retry blindly. */
  get isStale(): boolean {
    return this.status === 409;
  }
}
