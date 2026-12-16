import { eventDisplayText } from '@/domain/ai';
import { eventTag } from '@/domain/eventLog';
import type { WorldEvent } from '@/domain/events';
import { skillEventText } from '@/domain/skillFeedback';
import { specialIcon } from '@/domain/specialEvents';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import type { SpecialPhase } from './useSpecialEvents';

interface Props {
  event: WorldEvent;
  phase: SpecialPhase;
  onDismiss(): void;
}

/**
 * Highlight card at the top of the play log (phone: in the flow above the log, so it takes its own room
 * and covers no line; desktop: floating over the log's top-left corner, which is empty there): icon, accent glow, large server text. Tap to fold it
 * early; it folds into the accented log line by itself. Motion lives in CSS (`special-*`) and is off
 * under `prefers-reduced-motion`, which leaves the accent only.
 */
export function SpecialEventBanner({ event, phase, onDismiss }: Props) {
  const text =
    skillEventText(event, useSnapshot().data?.catalog?.skills) ?? eventDisplayText(event);
  return (
    <div
      role="status"
      data-phase={phase}
      className="special-card pointer-events-none relative z-20 mx-2 mt-2 shrink-0 lg:absolute lg:inset-x-auto lg:top-10 lg:left-3 lg:mx-0 lg:mt-0 lg:w-[min(28rem,calc(100%-1.5rem))]"
    >
      <button
        type="button"
        onClick={onDismiss}
        aria-label={`${eventTag(event)}: ${text} (탭하면 닫힘)`}
        className="special-glow pointer-events-auto flex min-h-14 w-full items-center gap-3 rounded-lg border-2 border-amber-300 bg-neutral-900 px-4 py-3 text-left shadow-xl"
      >
        <span aria-hidden="true" className="special-icon shrink-0 text-3xl">
          {specialIcon(event.kind)}
        </span>
        <span className="min-w-0">
          <span className="block text-xs font-semibold text-amber-300">{eventTag(event)}</span>
          <span className="block text-base font-bold text-white sm:text-lg">{text}</span>
        </span>
      </button>
    </div>
  );
}
