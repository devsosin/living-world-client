import { bearingVector, type ExplorationHint } from '@/domain/specialActions';
import { bearingLabel } from '@/domain/nearby';
import { Fixed } from './Fixed';

const FROM = 7;
const TO = 20;

/**
 * Dotted arrow from the player marker toward the bearing of an automatic-discovery hint (step 2). It says
 * "somewhere that way": no distance, no target. Step 1 has no bearing, so nothing is drawn on the map.
 */
export function HintArrow({ hint }: { hint: ExplorationHint | undefined }) {
  const v = hint?.step === 2 && hint.bearing ? bearingVector(hint.bearing) : null;
  if (!hint || !v) return null;
  const tip = { x: v.x * TO, y: v.y * TO };
  const head = (side: 1 | -1) => ({
    x: tip.x - v.x * 5 + side * -v.y * 3,
    y: tip.y - v.y * 5 + side * v.x * 3,
  });
  const [a, b] = [head(1), head(-1)];
  return (
    <Fixed>
      <g
        data-testid="hint-arrow"
        role="img"
        aria-label={`${bearingLabel(hint.bearing!)}쪽 어딘가에 흔적`}
      >
        <line
          x1={v.x * FROM}
          y1={v.y * FROM}
          x2={tip.x}
          y2={tip.y}
          strokeWidth={1.4}
          strokeDasharray="1.6 2.4"
          strokeLinecap="round"
          className="stroke-amber-300"
        />
        <polyline
          points={`${a.x},${a.y} ${tip.x},${tip.y} ${b.x},${b.y}`}
          fill="none"
          strokeWidth={1.4}
          strokeLinecap="round"
          strokeLinejoin="round"
          className="stroke-amber-300"
        />
      </g>
    </Fixed>
  );
}
