import { useState } from 'react';
import type { MapPoint } from '@/domain/map';
import type { PathView } from '@/domain/path';
import type { WorldSnapshot } from '@/domain/snapshot';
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
  path: PathView | null;
  /** Server reason for `blocked`, or the rejection of the confirm request. */
  message: string | null;
  /** False while moving, in a battle or when the server does not offer `move_to_point`. */
  enabled: boolean;
  sending: boolean;
  marker: TargetMarker | null;
  select(point: MapPoint): void;
  confirm(): void;
  clear(): void;
}

/**
 * Select → preview → confirm. The only thing sent is the target; nothing changes on screen until
 * the next snapshot confirms the move (no optimistic update).
 */
export function useMoveFlow(snapshot: WorldSnapshot): MoveFlow {
  const inBattle = useBattleStore((s) => s.start !== null);
  const enabled = !inBattle && snapshot.available_actions.includes('move_to_point');
  const [picked, setPicked] = useState<MapPoint | null>(null);
  const target = enabled ? picked : null;
  const preview = usePathPreview(target, snapshot.state_version);
  const { submit, pending, rejection } = useGuardedSubmit();

  let step: MoveStep = 'idle';
  if (target) step = preview.isError ? 'blocked' : preview.data ? 'ready' : 'loading';
  const path = step === 'ready' ? (preview.data?.path ?? null) : null;
  const message = preview.error?.message ?? rejection;
  const marker = target ? { point: target, status: markerStatus(step) } : null;

  return {
    step,
    target,
    path,
    message: step === 'blocked' || rejection ? message : null,
    enabled,
    sending: pending,
    marker,
    select: setPicked,
    clear: () => setPicked(null),
    confirm() {
      if (target && step === 'ready') {
        submit({ action_id: 'move_to_point', target }, () => setPicked(null));
      }
    },
  };
}

function markerStatus(step: MoveStep): TargetMarker['status'] {
  if (step === 'ready') return 'ready';
  return step === 'blocked' ? 'blocked' : 'pending';
}
