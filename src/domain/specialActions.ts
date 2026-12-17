import type { ActionId } from './actions';
import type { Bearing } from './nearby';
import type { WorldSnapshot } from './snapshot';
import type { GameSeconds } from './types';

/**
 * Special actions (design/29 3.1, server PR #267): situational markers the server puts on an action it
 * already offers (`action_id` is always in `available_actions`). Submitted with `POST /actions` using
 * `action_id` and `target_id`. Unknown `kind`s are shown like `discovery`. `training` (training ground: `train_dummy` / `start_training` / `stop_training`) is not listed in the action panel; the place card draws it.
 */
export type SpecialActionKind =
  'discovery' | 'hidden' | 'npc' | 'event' | 'training' | (string & Record<never, never>);

export interface SpecialAction {
  /** Deterministic `sa_<action_id>_<target_id>`. */
  id: string;
  kind: SpecialActionKind;
  label: string;
  /** Short note such as "게임 20분". */
  hint?: string;
  action_id: ActionId;
  target_id?: string;
  /** The item disappears after this game second. */
  expires_at_seconds?: GameSeconds;
}

/** What the player sees of the automatic discovery: a result only, never a gauge value. */
export interface ExplorationHint {
  /** 1 = a vague feeling (no bearing), 2 = a bearing. */
  step: number;
  bearing?: Bearing;
}

export interface Exploration {
  hint?: ExplorationHint;
}

const KNOWN_KINDS = ['discovery', 'hidden', 'npc', 'event'];

/** Kinds the client has no look for are drawn as `discovery`. */
export function specialKind(kind: SpecialActionKind): 'discovery' | 'hidden' | 'npc' | 'event' {
  return (KNOWN_KINDS.includes(kind) ? kind : 'discovery') as ReturnType<typeof specialKind>;
}

export const SPECIAL_KIND_ICON = { discovery: '✦', hidden: '◈', npc: '💬', event: '❗' } as const;

/** What the panel lists: the server's `special_actions` minus those already past `expires_at_seconds`. */
export function specialActions(
  snapshot: Pick<WorldSnapshot, 'special_actions'>,
  nowSeconds?: GameSeconds,
): SpecialAction[] {
  return (snapshot.special_actions ?? []).filter(
    (a) =>
      a.kind !== 'training' &&
      (nowSeconds === undefined ||
        a.expires_at_seconds === undefined ||
        a.expires_at_seconds > nowSeconds),
  );
}

/** Ids of items the player has not yet seen (opened the panel on). */
export function unseenSpecialIds(actions: readonly SpecialAction[], seen: readonly string[]) {
  return actions.map((a) => a.id).filter((id) => !seen.includes(id));
}

/** Unit vector on the screen (x right, y down) for a bearing; north is up. Unknown bearings give null. */
export function bearingVector(bearing: Bearing): { x: number; y: number } | null {
  const i = ['n', 'ne', 'e', 'se', 's', 'sw', 'w', 'nw'].indexOf(bearing);
  if (i < 0) return null;
  const rad = (i * Math.PI) / 4;
  return { x: Math.sin(rad), y: -Math.cos(rad) };
}
