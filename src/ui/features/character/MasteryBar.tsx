import { MASTERY_STEPS } from '@/domain/skills';
import { masteryHint } from '@/domain/skillView';

/**
 * Vague mastery bar (D-037): four segments, no numbers, plus a loose phrase for screen readers
 * and sighted users alike. The next threshold is never shown.
 */
export function MasteryBar({ steps, name }: { steps: number; name: string }) {
  return (
    <div className="flex items-center gap-2">
      <div
        role="img"
        aria-label={`${name} 숙련: ${masteryHint(steps)}`}
        className="flex flex-1 gap-0.5"
      >
        {Array.from({ length: MASTERY_STEPS }, (_, i) => (
          <span
            key={i}
            data-filled={i < steps}
            className={`h-2 flex-1 rounded-sm ${i < steps ? 'bg-amber-400' : 'bg-neutral-700'}`}
          />
        ))}
      </div>
      <span className="shrink-0 text-xs text-neutral-400">{masteryHint(steps)}</span>
    </div>
  );
}
