import { memo, useEffect } from 'react';
import { SkillIcon } from '@/ui/common/SkillIcon';
import type { ControlButton } from './controls';

interface Props {
  /** Joint battle: these controls steer only my own character. */
  joint?: boolean;
  buttons: ControlButton[];
  pending: boolean;
  /** The player is steering by hand; "자동" hands control back. */
  manual: boolean;
  error: string | null;
  onUse: (button: ControlButton) => void;
  onAuto: () => void;
}

const btn =
  'flex min-h-12 min-w-0 flex-1 basis-20 flex-col items-center justify-center rounded border px-1.5 py-1 text-sm lg:flex-none lg:min-w-24 lg:basis-auto';
const on = 'border-amber-300 bg-neutral-800 hover:bg-neutral-700';
const off = 'cursor-not-allowed border-neutral-700 bg-neutral-900 text-neutral-500';

/** Keys 1-3 trigger the buttons that are enabled, A returns to auto; ignored while typing. */
function useShortcuts(
  buttons: ControlButton[],
  pending: boolean,
  onUse: Props['onUse'],
  auto: () => void,
) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const t = e.target as HTMLElement | null;
      if (e.ctrlKey || e.metaKey || e.altKey || t?.closest('input,textarea,select')) return;
      if (e.key.toLowerCase() === 'a') return auto();
      const hit = buttons.find((b) => b.shortcut === e.key);
      if (hit?.enabled && !pending) onUse(hit);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [buttons, pending, onUse, auto]);
}

/**
 * Skill and tame buttons exactly as the server's candidates allow, plus the "자동" button.
 * A disabled button is a real `disabled` control, so a click cannot send a request.
 */
export const SkillBar = memo(function SkillBar({
  joint = false,
  buttons,
  pending,
  manual,
  error,
  onUse,
  onAuto,
}: Props) {
  useShortcuts(buttons, pending, onUse, () => manual && onAuto());
  return (
    <section
      aria-label={joint ? '내 캐릭터 전투 입력' : '전투 입력'}
      className="flex flex-col gap-1 px-2 pb-1"
    >
      <div className="flex flex-wrap gap-2">
        {buttons.map((b) => (
          <button
            key={b.key}
            type="button"
            disabled={!b.enabled || pending}
            aria-keyshortcuts={b.shortcut || undefined}
            onClick={() => onUse(b)}
            className={`${btn} ${b.enabled ? on : off}`}
          >
            <span className="flex w-full min-w-0 flex-col items-center justify-center gap-0.5 lg:flex-row lg:gap-1">
              <span className="flex items-center gap-1">
                {b.skill && <SkillIcon kind={b.skill.kind} icon={b.skill.icon} />}
                {b.shortcut && (
                  <kbd className="text-xs text-neutral-400 pointer-coarse:hidden">{b.shortcut}</kbd>
                )}
              </span>
              <span className="min-w-0 max-w-full truncate whitespace-nowrap" title={b.label}>
                {b.label}
              </span>
            </span>
            {b.cooldownSeconds !== null && (
              <span className="text-xs">⏱ {b.cooldownSeconds.toFixed(1)}초</span>
            )}
            {b.hint && <span className="text-xs">{b.hint}</span>}
          </button>
        ))}
        <button
          type="button"
          disabled={!manual || pending}
          aria-pressed={!manual}
          aria-keyshortcuts="a"
          onClick={onAuto}
          className={`${btn} ${manual ? on : 'border-neutral-600 bg-neutral-900 text-neutral-300'} lg:ml-auto`}
        >
          <span>
            <kbd className="mr-1 text-xs text-neutral-400 pointer-coarse:hidden">A</kbd>자동
          </span>
          <span className="text-xs">{manual ? '직접 이동 중' : '자동 행동 중'}</span>
        </button>
      </div>
      <p className="min-h-5 text-xs text-neutral-300">
        {pending && <span role="status">전송 중…</span>}
        {error && !pending && <span role="alert">거절됨: {error}</span>}
        {!pending && !error && joint
          ? '내 캐릭터만 조작합니다 · 맵을 눌러 이동 · 가장자리 구역으로 가면 나만 도주'
          : '맵을 눌러 이동 · 가장자리 구역으로 가면 도주'}
      </p>
    </section>
  );
});
