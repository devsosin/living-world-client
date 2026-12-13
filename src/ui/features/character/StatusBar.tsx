import { positionLabel } from '@/domain/characterView';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { GameClock } from '@/ui/common/GameClock';

/** Compact location / HP / time strip kept above every mobile tab. Read-only. */
export function StatusBar({ className }: { className?: string }) {
  const { data } = useSnapshot();
  return (
    <header
      aria-label="상태 바"
      className={`flex flex-wrap items-center justify-between gap-x-3 gap-y-1 border-b border-neutral-700 px-3 py-2 text-sm ${className ?? ''}`}
    >
      {data ? (
        <>
          <span className="whitespace-nowrap">
            {positionLabel(data.character.position, data.map)}
          </span>
          <span aria-label="HP" className="whitespace-nowrap tabular-nums">
            HP {data.character.hp}/{data.character.stats.max_hp}
          </span>
          <GameClock clock={data.clock} />
        </>
      ) : (
        <span className="text-neutral-400">불러오는 중…</span>
      )}
    </header>
  );
}
