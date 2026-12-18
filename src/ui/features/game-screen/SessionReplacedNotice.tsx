import { useEffect, useRef } from 'react';
import { useUiStore } from '@/ui/hooks/useUiStore';

interface Props {
  onReconnect: () => void;
}

/**
 * Full-screen, calm notice for a connection another tab/device took over (`replaced`). Auto-reconnect
 * is off on purpose (two tabs would fight over the character); the one button reconnects here, which
 * in turn replaces the other. The screen behind keeps its last confirmed state and is made `inert`
 * by the shell, so nothing can be sent from it.
 */
export function SessionReplacedNotice({ onReconnect }: Props) {
  const replaced = useUiStore((s) => s.connection === 'replaced');
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (replaced) button.current?.focus();
  }, [replaced]);
  if (!replaced) return null;
  return (
    <div
      role="alertdialog"
      aria-modal="true"
      aria-labelledby="session-replaced-title"
      className="fixed inset-0 z-50 flex flex-col items-center justify-center gap-4 bg-neutral-950/90 p-6 text-center"
    >
      <h2 id="session-replaced-title" className="text-lg font-semibold">
        다른 곳에서 접속했어요
      </h2>
      <p className="max-w-xs text-sm text-neutral-300">
        같은 캐릭터로 다른 탭이나 기기에서 접속해 이 화면은 잠시 멈췄어요.
      </p>
      <button
        ref={button}
        type="button"
        onClick={onReconnect}
        className="min-h-11 rounded border border-neutral-500 bg-neutral-800 px-4 text-sm hover:bg-neutral-700"
      >
        여기서 다시 접속
      </button>
    </div>
  );
}
