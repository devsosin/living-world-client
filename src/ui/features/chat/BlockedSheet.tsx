import { Sheet } from '@/ui/common/Sheet';
import { useBlocked, useSetBlocked } from '@/ui/hooks/useChat';

/** The players this one blocked, each with 해제. The server only stores ids, so lines show `#id`. */
export function BlockedSheet({ onClose }: { onClose: () => void }) {
  const blocked = useBlocked();
  const unblock = useSetBlocked();
  return (
    <Sheet title="차단 목록" onClose={onClose}>
      {blocked.length === 0 ? (
        <p className="text-sm text-neutral-400">차단한 사람이 없다.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {blocked.map((id) => (
            <li key={id} className="flex items-center gap-2 text-sm">
              <span className="flex-1">캐릭터 #{id}</span>
              <button
                type="button"
                disabled={unblock.isPending}
                onClick={() => unblock.mutate({ characterId: id, blocked: false })}
                className="min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 hover:bg-neutral-700 disabled:opacity-50"
              >
                해제
              </button>
            </li>
          ))}
        </ul>
      )}
      {unblock.isError ? (
        <p role="alert" className="text-sm text-red-300">
          해제하지 못했다.
        </p>
      ) : null}
    </Sheet>
  );
}
