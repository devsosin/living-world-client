import { useState } from 'react';
import { moveOptions } from '@/domain/actionView';
import type { MapPoint } from '@/domain/map';
import { findLocation } from '@/domain/mapPosition';
import type { LocationId } from '@/domain/types';
import type { MoveMode, PathView } from '@/domain/path';
import { movementMode } from '@/domain/moveMode';
import type { WorldSnapshot } from '@/domain/snapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { useBattleStore } from '@/ui/hooks/useBattleStore';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { usePathPreview } from '@/ui/hooks/usePathPreview';
import type { TargetMarker } from './mapView';

export type MoveStep =
  /** Nothing chosen. */
  | 'idle'
  /** Asking the server for the path. */
  | 'loading'
  /** The server's path is shown; waiting for the player to confirm. */
  | 'ready'
  /** The server refused the target (e.g. `UNREACHABLE`); `message` is its reason. */
  | 'blocked';

export interface MoveFlow {
  step: MoveStep;
  target: MapPoint | null;
  /** Set when the target is a location: confirming sends `move_to_location` (arrives at the node). */
  location: LocationId | null;
  /** Name of the chosen location, for the panel text. */
  targetName: string | null;
  path: PathView | null;
  /** Travel mode the move will be sent with: the player's choice (`walk` by default), or the mode of the move in progress. */
  mode: MoveMode;
  /** A move is in progress: the map's moving panel switches its mode, so no second picker is shown. */
  moving: boolean;
  /** Server previews of both modes once known, to compare the times. */
  times: Partial<Record<MoveMode, PathView>>;
  setMode(mode: MoveMode): void;
  /** Server reason for `blocked`, or the rejection of the confirm request. */
  message: string | null;
  /** False in a battle or when the server offers no move. */
  enabled: boolean;
  sending: boolean;
  marker: TargetMarker | null;
  select(point: MapPoint): void;
  /** A tap on a location marker: a location move when the server offers one, else a point move there. */
  selectNode(id: LocationId): void;
  /** The server offers `party_propose_move` (this character leads a party that can start a joint move). */
  canProposeParty: boolean;
  /** Sends the chosen destination to the party as a ready check instead of moving alone. */
  proposeParty(): void;
  confirm(): void;
  clear(): void;
}

/**
 * Select → preview → confirm. The only thing sent is the target; nothing changes on screen until
 * the next snapshot confirms the move (no optimistic update). A location marker is sent as
 * `move_to_location` when the server offers it for that place (so the character arrives at the
 * node), anything else as `move_to_point`. The preview is the server's path to the same point.
 */
export function useMoveFlow(snapshot: WorldSnapshot): MoveFlow {
  const inBattle = useBattleStore((s) => s.start !== null);
  const offered = (id: 'move_to_point' | 'move_to_location' | 'cancel_move') =>
    snapshot.available_actions.includes(id);
  // While moving the server lists `cancel_move` (not the move actions) yet accepts a new target and
  // the preview, so a move in progress counts as "can move" (no cancel first).
  const enabled =
    !inBattle &&
    (offered('move_to_point') || offered('move_to_location') || offered('cancel_move'));
  const [picked, setPicked] = useState<{ point: MapPoint; location: LocationId | null } | null>(
    null,
  );
  const target = enabled ? (picked?.point ?? null) : null;
  const location = target ? (picked?.location ?? null) : null;
  const [chosenMode, setMode] = useState<MoveMode>('walk');
  const moving = snapshot.movement !== null;
  // A retarget keeps the mode the character moves in; the next snapshot confirms any switch.
  const mode = moving ? movementMode(snapshot.movement) : chosenMode;
  const walk = usePathPreview(target, snapshot.state_version, 'walk');
  const run = usePathPreview(target, snapshot.state_version, 'run');
  const preview = mode === 'run' ? run : walk;
  const continueAfterBattle = useUiStore((s) => s.continueAfterBattle);
  const { submit, pending, rejection } = useGuardedSubmit();

  let step: MoveStep = 'idle';
  if (target) {
    step = preview.isError ? 'blocked' : preview.data ? 'ready' : 'loading';
  }
  const path = step === 'ready' ? (preview.data?.path ?? null) : null;
  const times = {
    ...(walk.data ? { walk: walk.data.path } : {}),
    ...(run.data ? { run: run.data.path } : {}),
  };
  const message = preview.error?.message ?? rejection;
  const marker = target ? { point: target, status: markerStatus(step) } : null;

  return {
    step,
    target,
    location,
    targetName: location ? (findLocation(snapshot.map, location)?.name ?? location) : null,
    path,
    mode,
    moving,
    times,
    setMode,
    message: step === 'blocked' || rejection ? message : null,
    enabled,
    sending: pending,
    marker,
    select: (point) => setPicked({ point, location: null }),
    selectNode(id) {
      const loc = findLocation(snapshot.map, id);
      if (!loc) return;
      const reachable =
        offered('move_to_location') && moveOptions(snapshot).some((o) => o.id === id);
      if (reachable) setPicked({ point: loc.point, location: id });
      else if (offered('move_to_point') || offered('cancel_move'))
        setPicked({ point: loc.point, location: null });
    },
    canProposeParty: enabled && snapshot.available_actions.includes('party_propose_move'),
    proposeParty() {
      if (!target || step !== 'ready') return;
      submit({ action_id: 'party_propose_move', target, ...(mode === 'run' ? { mode } : {}) }, () =>
        setPicked(null),
      );
    },
    clear: () => setPicked(null),
    confirm() {
      if (!target || step !== 'ready') return;
      const base = location
        ? ({ action_id: 'move_to_location', target_id: location } as const)
        : ({ action_id: 'move_to_point', target } as const);
      const draft = {
        ...base,
        ...(mode === 'run' ? { mode } : {}),
        // The server's default is on, so only the opt-out is sent.
        ...(continueAfterBattle ? {} : { continue_after_battle: false }),
      };
      submit(draft, () => setPicked(null));
    },
  };
}

function markerStatus(step: MoveStep): TargetMarker['status'] {
  if (step === 'ready') return 'ready';
  return step === 'blocked' ? 'blocked' : 'pending';
}
