import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { ArmySummary } from './ArmySummary';
import { PendingTamedList } from './PendingTamedList';
import { TacticSetting } from './TacticSetting';

/** Army view from the server snapshot: units, then captures waiting for a decision. */
export function ArmyPanel() {
  const { data } = useSnapshot();
  if (!data) return null;
  return (
    <div className="flex flex-col gap-4 p-3">
      <ArmySummary army={data.army} />
      <TacticSetting snapshot={data} />
      <PendingTamedList
        pending={data.pending_tamed}
        army={data.army.units}
        offered={data.available_actions}
      />
    </div>
  );
}
