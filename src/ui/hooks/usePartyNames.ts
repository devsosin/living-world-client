import { useCallback } from 'react';
import type { EntityId } from '@/domain/types';
import { useSnapshot } from './useSnapshot';

/**
 * Who is who in a joint battle's result: the viewing character's id and a character-id → name lookup
 * from `snapshot.party` (and the viewer's own name). An unknown id reads as "동료".
 */
export function usePartyNames() {
  const snapshot = useSnapshot().data;
  const me = snapshot?.character.id;
  const myName = snapshot?.character.name;
  const members = snapshot?.party?.members;
  const nameOf = useCallback(
    (character: EntityId): string =>
      character === me
        ? (myName ?? '나')
        : (members?.find((m) => m.character_ref === character)?.name ?? '동료'),
    [me, myName, members],
  );
  return { me, nameOf, members };
}
