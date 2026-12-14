import { positionLabel } from '@/domain/characterView';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { MoveModeToggle } from './MoveModeToggle';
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
          {data.character.stamina && (
            <span aria-label="스태미나" className="whitespace-nowrap tabular-nums">
              스태 {data.character.stamina.current}/{data.character.stamina.max}
            </span>
          )}
          <GameClock clock={data.clock} />
          {data.movement && (
            <div className="basis-full">
              <MoveModeToggle snapshot={data} />
            </div>
          )}
        </>
      ) : (
        <span className="text-neutral-400">불러오는 중…</span>
      )}
    </header>
  );
}
