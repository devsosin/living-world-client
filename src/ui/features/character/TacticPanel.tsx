import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { TacticSetting } from './TacticSetting';

/** The 전술 tab of the play column: the current preset and the entry to change it. */
export function TacticPanel({ className }: { className?: string }) {
  const { data } = useSnapshot();
  if (!data) return null;
  return (
    <div className={`p-3 ${className ?? ''}`}>
      <TacticSetting snapshot={data} />
    </div>
  );
}
