import { useState } from 'react';
import { Sheet } from '@/ui/common/Sheet';
import { useLogout, useMe } from '@/ui/hooks/useAccount';

/**
 * Account info and leaving this device. The server keeps only a hash of the recovery code, so there is
 * nothing to show again or to regenerate (docs/accounts.md has no such call): the sheet says so.
 */
export function AccountSheet({ onClose }: { onClose: () => void }) {
  const me = useMe(true);
  const logout = useLogout();
  const [confirm, setConfirm] = useState(false);
  return (
    <Sheet title="계정" onClose={onClose}>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-neutral-400">캐릭터</dt>
        <dd>{me.data?.characters.map((c) => `${c.name} (Lv.${c.level})`).join(', ') || '—'}</dd>
        <dt className="text-neutral-400">복구 코드</dt>
        <dd className="text-neutral-300">
          처음 만들 때 한 번만 보여 드렸어요. 서버는 코드를 저장하지 않아 다시 볼 수 없어요.
        </dd>
      </dl>
      {confirm ? (
        <div
          role="group"
          aria-label="나가기 확인"
          className="flex flex-col gap-2 rounded border border-red-300/40 p-3 text-sm"
        >
          <p>이 기기에서 나가요. 복구 코드를 저장해 두지 않았다면 이 캐릭터로 돌아올 수 없어요.</p>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={logout.isPending}
              onClick={() => logout.mutate()}
              className="min-h-11 rounded bg-red-800 px-3 font-semibold hover:bg-red-700 disabled:opacity-50"
            >
              나가기
            </button>
            <button
              type="button"
              onClick={() => setConfirm(false)}
              className="min-h-11 rounded border border-neutral-500 px-3 hover:bg-neutral-800"
            >
              취소
            </button>
          </div>
        </div>
      ) : (
        <button
          type="button"
          onClick={() => setConfirm(true)}
          className="min-h-11 self-start rounded border border-neutral-500 px-3 text-sm hover:bg-neutral-800"
        >
          이 기기에서 나가기
        </button>
      )}
    </Sheet>
  );
}
