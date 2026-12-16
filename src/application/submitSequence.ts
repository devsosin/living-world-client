import type { ActionAccepted, ActionDraft } from '@/domain/actions';
import type { StateVersion } from '@/domain/types';
import type { ApiPort } from './ports';

/**
 * Sends actions one after another as one gesture (e.g. `cancel_move` then `move_to_point`).
 * Each accepted response carries the new `state_version`, which the next action must send;
 * a rejection stops the sequence and throws, so nothing after it is sent.
 */
export async function submitSequence(
  api: Pick<ApiPort, 'submitAction'>,
  drafts: readonly ActionDraft[],
  stateVersion: StateVersion,
): Promise<ActionAccepted> {
  let version = stateVersion;
  let last: ActionAccepted | undefined;
  for (const draft of drafts) {
    last = await api.submitAction(draft, version);
    version = last.state_version;
  }
  if (!last) throw new Error('submitSequence needs at least one action');
  return last;
}
