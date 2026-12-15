import type { ReactNode } from 'react';
import { useGameSeconds } from '@/ui/hooks/useGameSeconds';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { ArmySummary } from './ArmySummary';
import { PendingTamedList } from './PendingTamedList';
import { TacticSetting } from './TacticSetting';

/**
 * 부대/전술: the one place for army content. Desktop: the 부대/전술 tab beside the play log;
 * phone: the 부대 bottom tab. Order: tactic, `formation`, units, pending captures.
 *
 * `formation` is the reserved slot for the battlefield grid editor (N×N placement). It stays
 * empty until the server contract and the design decision exist; do not fill it with mock UI.
 */
export function ArmyPanel({ formation }: { formation?: ReactNode }) {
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
      <TacticSetting snapshot={data} />
      {formation}
      <ArmySummary
        army={data.army}
        unitSkills={data.catalog?.unit_skills}
        unitTraits={data.catalog?.unit_traits}
        rest={data.rest}
        snapshotSeconds={data.clock.game_time_seconds}
        now={now}
        offered={data.available_actions}
      />
      <PendingTamedList
        pending={data.pending_tamed}
        unitTraits={data.catalog?.unit_traits}
        army={data.army.units}
        offered={data.available_actions}
      />
    </div>
  );
}
