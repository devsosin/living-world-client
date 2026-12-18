import { useCallback, useRef, useState } from 'react';
import { ApiError } from '@/application/errors';
import { reasonText, type BattleInputDraft, type Vec2 } from '@/domain/battle';
import type { SkillDef } from '@/domain/skills';
import { useSubmitBattleInput } from '@/ui/hooks/useSubmitBattleInput';

/** A move target is dropped once the player is this close (display only; the server moves it). */
const ARRIVED = 0.35;

/**
 * Sends battle inputs and tracks what to show: pending (buttons locked meanwhile), the server's
 * last rejection, and the manual move target marker. Nothing here changes the battle; the field
 * only reflects later frames.
 */
export function useBattleControls(
  battleId: number,
  playerPos: Vec2 | null,
  skillDefs?: readonly SkillDef[],
) {
  const { mutate, isPending } = useSubmitBattleInput(battleId);
  const [target, setTarget] = useState<Vec2 | null>(null);
  /** Synchronous guard: two clicks in one event turn must not both go out. */
  const inFlight = useRef(false);
  const [error, setError] = useState<string | null>(null);

  const send = useCallback(
    (input: BattleInputDraft) => {
      if (inFlight.current) return;
      inFlight.current = true;
      setError(null);
      mutate(input, {
        onSuccess: () => {
          if (input.action_id === 'move_unit') setTarget([input.to.x, input.to.y]);
          if (input.action_id === 'set_auto') setTarget(null);
        },
        onSettled: () => {
          inFlight.current = false;
        },
        onError: (e) => {
          const weapon =
            input.action_id === 'use_skill'
              ? skillDefs?.find((d) => d.id === input.skill_id)?.requires_weapon
              : undefined;
          setError(reasonText(e instanceof ApiError ? e.code : null, weapon));
        },
      });
    },
    [mutate, skillDefs],
  );

  // Dropped during render (not in an effect) once the player has reached it.
  const arrived =
    target !== null &&
    playerPos !== null &&
    Math.hypot(target[0] - playerPos[0], target[1] - playerPos[1]) < ARRIVED;
  if (arrived) setTarget(null);

  return {
    send,
    pending: isPending,
    error,
    target,
    manual: target !== null,
  };
}
