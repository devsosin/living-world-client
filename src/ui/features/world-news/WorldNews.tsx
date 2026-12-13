import { GameClock } from '@/ui/common/GameClock';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

interface Props {
  className?: string;
}

/** World news panel. The header carries the live imperial date/time (desktop's only clock). */
export function WorldNews({ className }: Props) {
  const { data } = useSnapshot();
  return (
    <section aria-label="세계 소식" className={`flex flex-col ${className ?? ''}`}>
      <header className="border-b border-neutral-700 px-3 py-2">
        <h2 className="text-xs text-neutral-400">세계 소식</h2>
        {data ? (
          <GameClock clock={data.clock} withPeriod className="text-base text-neutral-100" />
        ) : (
          <p className="text-neutral-400">불러오는 중…</p>
        )}
      </header>
      <p className="m-auto p-4 text-neutral-400">소식이 아직 없습니다.</p>
    </section>
  );
}
