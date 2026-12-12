import type { ApiErrorBody } from '@/domain/actions';

/** A non-2xx response or an unreadable body. `code`/`stateVersion` come from the rejection body when present. */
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

  static fromRejection(status: number, body: ApiErrorBody): ApiError {
    return new ApiError(status, body.message, body.code, body.state_version);
  }

  /** `expected_state_version` mismatch (409): refetch the snapshot, do not retry blindly. */
  get isStale(): boolean {
    return this.code === 'STALE_STATE_VERSION' || (this.code === null && this.status === 409);
  }
}
