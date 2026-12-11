import { characterStatus, positionLabel } from '@/domain/characterView';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { ArmySummary } from './ArmySummary';
import { GameClock } from './GameClock';
import { StatMeter } from './StatMeter';

/** Read-only view of the server snapshot: no control here sends a command. */
export function CharacterPanel() {
  const { data, isPending, isError, refetch, isFetching } = useSnapshot();

  if (isPending)
    return (
      <p role="status" className="p-3 text-neutral-400">
        캐릭터 정보를 불러오는 중…
      </p>
    );
  if (isError) {
    return (
      <div role="alert" className="flex flex-col items-start gap-2 p-3">
        <p>캐릭터 정보를 불러오지 못했습니다.</p>
        <button
          type="button"
          disabled={isFetching}
          onClick={() => void refetch()}
          className="rounded border border-neutral-600 px-3 py-1 disabled:opacity-50"
        >
          다시 시도
        </button>
      </div>
    );
  }

  const { character: c, army, clock, map } = data;
  return (
    <section aria-label="캐릭터" className="flex flex-col gap-3 p-3">
      <header>
        <h2 className="text-lg font-semibold">{c.name}</h2>
        <p className="text-sm text-neutral-400">
          Lv.{c.level} {c.job === 'adventurer' ? '모험가' : c.job} · {characterStatus(data)}
        </p>
        <GameClock clock={clock} />
      </header>
      <div className="flex flex-col gap-1">
        <StatMeter label="HP" value={c.hp} max={c.stats.max_hp} barClass="bg-red-500" />
        <StatMeter label="MP" value={c.mp} max={c.stats.max_mp} barClass="bg-blue-500" />
      </div>
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-neutral-400">골드</dt>
        <dd>{c.gold} G</dd>
        <dt className="text-neutral-400">식량</dt>
        <dd>{c.food}</dd>
        <dt className="text-neutral-400">위치</dt>
        <dd>{positionLabel(c.position, map)}</dd>
      </dl>
      <ArmySummary army={army} />
    </section>
  );
}
