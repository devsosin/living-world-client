import type { MapPoint } from './map';
import type { EntityId } from './types';

/** Party size limit (design/12 D-186: 2~4 people; one alone is not a party). */
export const PARTY_MAX_MEMBERS = 4;

/**
 * One member as the server shows the party to its members (D-191: exact values for party members
 * only). `ready` is the joint-move ready-check answer (`false` when no check is running).
 */
export interface PartyMember {
  character_ref: EntityId;
  name: string;
  /** Offline members stay in the party (up to 30 min) but sit out party moves and battles. */
  online: boolean;
  /** Last valid position; absent while hidden. */
  pos?: MapPoint;
  /** 0..1 */
  hp_ratio: number;
  /** 0..1 */
  mp_ratio: number;
  ready: boolean;
}

/** An invite the leader sent and that has not been answered yet; gone at `expires_at_ms` (real time). */
export interface PartySentInvite {
  invite_id: number;
  to_name: string;
  expires_at_ms: number;
}

/** `GET snapshot.party`: absent / null when the character is in no party. `members` is in join order. */
export interface Party {
  id: number;
  leader: EntityId;
  members: PartyMember[];
  /** Invites waiting for an answer (leader's view; they count against the free places). */
  pending_invites?: PartySentInvite[];
}

/** An invite this character received (`snapshot.party_invites`, event `party_invite_received`). */
export interface PartyInvite {
  invite_id: number;
  party_id: number;
  from_name: string;
  /** Server wall-clock Unix ms (same clock as `snapshot.clock.server_time_ms`); 60 s after sending. */
  expires_at_ms: number;
}

/** Why a received invite is gone (event `party_invite_ended`). */
export type PartyInviteEnd = 'expired' | 'declined' | 'cancelled' | 'accepted';
