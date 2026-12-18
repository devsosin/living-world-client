import type { MapPoint } from './map';
import type { Bearing } from './nearby';
import type { EntityId } from './types';

/** Party size limit (server `CAPACITY`; design/12 D-186: 2~4 people, one alone is not a party). */
export const PARTY_MAX_MEMBERS = 4;

/**
 * One member in `snapshot.party`. Names and presence only: the exact HP/MP/position of party
 * members arrive in `snapshot.players` (`PartyPlayer`), not here.
 */
export interface PartyMember {
  /** Character reference (entity id); `party_kick` / `party_transfer` take it in `target_id`. */
  character_ref: EntityId;
  name: string;
  /** Offline members stay in the party (30 min; a leader 2 min) but sit out party moves and battles. */
  online: boolean;
}

/** `snapshot.party`: absent when the character is in no party. `members` is in join order, the leader included. */
export interface Party {
  id: number;
  leader: EntityId;
  members: PartyMember[];
}

/** An invite this character received (`snapshot.party_invites`, event `party_invite_received`). */
export interface PartyInvite {
  invite_id: number;
  /** The inviting character. */
  from: EntityId;
  from_name: string;
  /** Server wall-clock Unix ms (same clock as `snapshot.clock.server_time_ms`); 60 s after sending. */
  expires_at_ms: number;
}

/**
 * Why a received invite is gone (event `party_invite_ended`). Accepting one sends no ended event
 * for that invite: the snapshot just stops listing it (other invites to the same person end `cancelled`).
 */
export type PartyInviteEnd = 'expired' | 'declined' | 'cancelled';

/** `snapshot.players[]` of a party member: exact values, visible to the party only (D-191). */
export interface PartyPlayer {
  visibility: 'party';
  id: EntityId;
  name: string;
  job: string;
  point: MapPoint;
  hp: number;
  max_hp: number;
  mp: number;
  max_mp: number;
  online: boolean;
}

/** `snapshot.players[]` of someone in perception range who is not in the party: coarse values only. */
export interface NearbyPlayer {
  visibility: 'nearby';
  name: string;
  job: string;
  bearing: Bearing;
  distance_km: number;
}

/** A `players` entry; entries with an unknown `visibility` are to be ignored. */
export type PlayerView = PartyPlayer | NearbyPlayer;
