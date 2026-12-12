import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { ArmySummary } from './ArmySummary';

/** Read-only army view from the server snapshot. */
export function ArmyPanel() {
  const { data } = useSnapshot();
  if (!data) return null;
  return (
    <div className="p-3">
      <ArmySummary army={data.army} />
    </div>
  );
}
