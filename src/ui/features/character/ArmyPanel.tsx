import { useGameSeconds } from '@/ui/hooks/useGameSeconds';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { ArmySummary } from './ArmySummary';
import { PendingTamedList } from './PendingTamedList';
import { TacticSetting } from './TacticSetting';

/** Army view from the server snapshot: units, then captures waiting for a decision. */
export function ArmyPanel() {
  const { data, dataUpdatedAt } = useSnapshot();
  // While resting, unit HP bars follow a line to `full_at_seconds` like the character's; snapshots correct it.
  const now = useGameSeconds(
    data?.clock ?? { game_time_seconds: 0, time_scale: 1, server_time_ms: 0 },
    dataUpdatedAt,
    !!data?.rest,
  );
  if (!data) return null;
  return (
    <div className="flex flex-col gap-4 p-3">
      <ArmySummary
        army={data.army}
        rest={data.rest}
        snapshotSeconds={data.clock.game_time_seconds}
        now={now}
      />
      <TacticSetting snapshot={data} />
      <PendingTamedList
        pending={data.pending_tamed}
        army={data.army.units}
        offered={data.available_actions}
      />
    </div>
  );
}
