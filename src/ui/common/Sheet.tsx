import { useEffect, useId, useRef, type ReactNode } from 'react';

const closeButtonClass =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

interface Props {
  title: string;
  /** Shown between the title and 닫기 (e.g. gold held). */
  extra?: ReactNode;
  /** Close: 닫기, Escape and, unless `backdropDismiss` is off, a tap on the dimmed backdrop. */
  onClose: () => void;
  /** Off: a sheet that has its own way out (a conversation); no 닫기 button, focus stays with the caller. */
  closeButton?: boolean;
  backdropDismiss?: boolean;
  children: ReactNode;
}

/**
 * The game's modal sheet (UX audit): dimmed backdrop, a bottom sheet on a phone and a floating card at
 * the bottom-left on desktop, the title row with the one 닫기 button at its right end. Focus goes to
 * 닫기 when it opens. Mount it only while open, so the content below starts fresh each time.
 */
export function Sheet({
  title,
  extra,
  onClose,
  closeButton = true,
  backdropDismiss = true,
  children,
}: Props) {
  const titleId = useId();
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  return (
    <>
      <div
        aria-hidden
        className="fixed inset-0 z-20 bg-black/50"
        onClick={backdropDismiss ? onClose : undefined}
      />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby={titleId}
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        className="fixed inset-x-0 bottom-0 z-30 flex max-h-[85dvh] flex-col gap-3 overflow-y-auto rounded-t-xl border border-neutral-600 bg-neutral-900 p-4 shadow-xl lg:inset-x-auto lg:bottom-4 lg:left-4 lg:w-[26rem] lg:rounded-xl"
      >
        <div className="flex items-center gap-2">
          <h2 id={titleId} className="flex-1 text-base font-semibold">
            {title}
          </h2>
          {extra}
          {closeButton && (
            <button ref={closeRef} type="button" onClick={onClose} className={closeButtonClass}>
              닫기
            </button>
          )}
        </div>
        {children}
      </div>
    </>
  );
}
