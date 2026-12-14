import type { Movement } from './movement';
import type { MoveMode } from './path';
import type { Stamina } from './character';
import { formatImperialTime } from './clock';
import type { WorldSnapshot } from './snapshot';

export const MOVE_MODE_LABELS: Record<MoveMode, string> = { walk: '걷기', run: '달리기' };

export const RUN_TRACE_HINT = '달리는 동안에는 흔적을 놓치기 쉽습니다.';

/** Mode of a move in progress; `walk` when the server did not say. */
export const movementMode = (m: Movement | null): MoveMode => m?.mode ?? 'walk';

/** The other mode: what the toggle would switch to. */
export const otherMode = (mode: MoveMode): MoveMode => (mode === 'run' ? 'walk' : 'run');

/** "스태미나가 떨어지면 걷기로 바뀜 (제국력 … 14시 30분)": only while a switch is planned. */
export function modeSwitchText(m: Movement | null): string | null {
  const sw = m?.mode_switch;
  if (!sw) return null;
  const when = formatImperialTime(sw.at_seconds);
  return sw.mode === 'walk'
    ? `스태미나가 떨어지면 걷기로 바뀜 (${when})`
    : `${MOVE_MODE_LABELS[sw.mode]}(으)로 바뀜 (${when})`;
}

/** Toggle button text: names the mode it switches to. */
export const modeToggleLabel = (current: MoveMode): string =>
  current === 'run' ? '걷기로 전환' : '달리기로 전환';

/** The server offers `set_move_mode` only while moving; this is the toggle, or null when not offered. */
export function moveModeToggle(
  s: Pick<WorldSnapshot, 'available_actions' | 'movement'>,
): { current: MoveMode; next: MoveMode; label: string } | null {
  if (!s.movement || !s.available_actions.includes('set_move_mode')) return null;
  const current = movementMode(s.movement);
  return { current, next: otherMode(current), label: modeToggleLabel(current) };
}

/** Whether the stamina is spent, for the empty-bar note. */
export const staminaEmpty = (s: Stamina): boolean => s.current <= 0;
