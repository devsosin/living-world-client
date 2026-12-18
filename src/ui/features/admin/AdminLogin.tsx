import { useId, useState, type SubmitEvent } from 'react';
import { ApiError } from '@/application/errors';
import { useAdminLogin } from '@/ui/hooks/useAdmin';

/** Why a login failed, in words for the operator. */
function loginError(error: unknown): string {
  if (error instanceof ApiError) {
    if (error.status === 401) return '토큰이 맞지 않는다.';
    if (error.status === 403 || error.status === 404) return '이 서버는 관리자 기능이 꺼져 있다.';
  }
  return '서버에 연결하지 못했다.';
}

/** Admin token entry. Accounts are not involved: the token is the only credential. */
export function AdminLogin() {
  const { login } = useAdminLogin();
  const [token, setToken] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const inputId = useId();

  async function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const value = token.trim();
    if (!value || busy) return;
    setBusy(true);
    setError(null);
    try {
      await login(value);
    } catch (err) {
      setError(loginError(err));
      setBusy(false);
    }
  }

  return (
    <form
      onSubmit={(e) => void submit(e)}
      className="mx-auto mt-16 flex w-full max-w-sm flex-col gap-3 rounded border border-neutral-700 bg-neutral-800 p-4"
    >
      <h1 className="text-lg font-semibold">운영 화면</h1>
      <label htmlFor={inputId} className="text-sm text-neutral-300">
        관리자 토큰
      </label>
      <input
        id={inputId}
        type="password"
        autoComplete="off"
        value={token}
        onChange={(e) => setToken(e.target.value)}
        className="min-h-11 rounded border border-neutral-600 bg-neutral-900 px-3"
      />
      {error ? (
        <p role="alert" className="text-sm text-red-300">
          {error}
        </p>
      ) : null}
      <button
        type="submit"
        disabled={busy || token.trim() === ''}
        className="min-h-11 rounded bg-sky-700 px-3 font-semibold disabled:opacity-50"
      >
        {busy ? '확인하는 중…' : '들어가기'}
      </button>
      <p className="text-xs text-neutral-400">토큰은 이 탭이 열려 있는 동안만 기억한다.</p>
    </form>
  );
}
