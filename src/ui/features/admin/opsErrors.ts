import { ApiError } from '@/application/errors';

/** Operator-facing text of an ops call that failed; `codes` names the server's `{ "error": code }` values. */
export function opsErrorText(error: unknown, codes: Record<string, string>): string {
  if (error instanceof ApiError && error.code && codes[error.code]) return codes[error.code]!;
  return '처리하지 못했다. 상태를 다시 확인한다.';
}
