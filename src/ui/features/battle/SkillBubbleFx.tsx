import { SKILL_BUBBLE_MS, type SkillBubble } from '@/domain/battle';
import { useSkillLabel } from '@/ui/hooks/skillLabelContext';

/** How far the bubble rises over its life, in map units. */
const RISE = 0.8;
const FONT = 0.9;

/**
 * A unit's skill name in a speech bubble over it, from the server's `unit_skill_used`. It only
 * shows what the server already decided; a role-less `<g>` so the text is not read twice (the
 * log already says it).
 */
export function SkillBubbleFx({
  bubble,
  at,
}: {
  bubble: SkillBubble;
  at: readonly [number, number];
}) {
  const k = Math.min(1, bubble.elapsedMs / SKILL_BUBBLE_MS);
  const text = useSkillLabel()(bubble.skill);
  const w = text.length * FONT * 1.05 + 1;
  const y = at[1] - 2.9 - RISE * k;
  return (
    <g
      data-testid="skill-bubble"
      role="presentation"
      pointerEvents="none"
      opacity={k < 0.7 ? 1 : 1 - (k - 0.7) / 0.3}
    >
      <rect
        x={at[0] - w / 2}
        y={y - FONT * 1.05}
        width={w}
        height={FONT * 1.5}
        rx={0.4}
        className="fill-neutral-900 stroke-sky-300"
        strokeWidth={0.1}
      />
      <text
        x={at[0]}
        y={y}
        textAnchor="middle"
        fontSize={FONT}
        fontWeight="bold"
        className="fill-sky-200"
      >
        {text}
      </text>
    </g>
  );
}
