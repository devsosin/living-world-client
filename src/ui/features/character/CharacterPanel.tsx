import { JobIcon } from '@/ui/common/JobIcon';
import { characterStatus, positionLabel } from '@/domain/characterView';
import { jobLabel } from '@/domain/labels';
import { shownVitals } from '@/domain/rest';
import { expProgress, levelText } from '@/domain/levelView';
import { useGameSeconds } from '@/ui/hooks/useGameSeconds';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { BagPanel } from './bag/BagPanel';
import { ClassSheet } from './ClassSheet';
import { CharacterSheetTabs } from './CharacterSheetTabs';
import { MoveModeToggle } from './MoveModeToggle';
import { RestStatus } from './RestStatus';
import { SkillsPanel } from './SkillsPanel';
import { AbilitySheet } from './stats/AbilitySheet';
import { StatusSheet } from './StatusSheet';
import { StartingWeaponChoice } from './StartingWeaponChoice';
import { StatMeter } from './StatMeter';
import { Food } from '@/ui/common/Food';
import { Gold } from '@/ui/common/Gold';

/** Read-only view of the server snapshot: no control here sends a command. */
export function CharacterPanel() {
  const { data, isPending, isError, refetch, isFetching, dataUpdatedAt } = useSnapshot();
  // Between snapshots the bars follow a straight line to `full_at_seconds`; each snapshot corrects it.
  const now = useGameSeconds(
    data?.clock ?? { game_time_seconds: 0, time_scale: 1, server_time_ms: 0 },
    dataUpdatedAt,
    !!data?.rest,
  );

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

  const { character: c, map, rest } = data;
  const exp = expProgress(c);
  const vitals = shownVitals(c, rest, data.clock.game_time_seconds, now);
  return (
    <section aria-label="캐릭터" className="flex flex-col gap-3 p-3">
      <header>
        <h2 className="text-lg font-semibold">{c.name}</h2>
        <p className="text-sm text-neutral-400">
          {levelText(c)} <JobIcon job={c.job} /> {jobLabel(c.job)} · {characterStatus(data)}
        </p>
      </header>
      <div className="flex flex-col gap-1">
        {exp && (
          <StatMeter
            label="경험"
            value={exp.into}
            max={exp.span}
            barClass="bg-amber-400"
            meterLabel={exp.spoken}
            display={exp.text}
            valueWidth="w-28"
          />
        )}
        <StatMeter label="HP" value={vitals.hp} max={c.stats.max_hp} barClass="bg-red-500" />
        <StatMeter label="MP" value={vitals.mp} max={c.stats.max_mp} barClass="bg-blue-500" />
        {c.stamina && (
          <StatMeter
            label="스태"
            value={c.stamina.current}
            max={c.stamina.max}
            barClass="bg-lime-500"
            meterLabel="스태미나"
          />
        )}
      </div>
      <StartingWeaponChoice />
      {rest && <RestStatus rest={rest} now={now} />}
      {/* Phone: the status bar above every tab already shows it. */}
      <MoveModeToggle snapshot={data} className="max-lg:hidden" />
      <dl className="grid grid-cols-[auto_1fr] gap-x-3 gap-y-1 text-sm">
        <dt className="text-neutral-400">골드</dt>
        <dd>
          <Gold amount={c.gold} />
        </dd>
        <dt className="text-neutral-400">식량</dt>
        <dd>
          <Food amount={c.food} />
        </dd>
        <dt className="text-neutral-400">위치</dt>
        <dd>{positionLabel(c.position, map)}</dd>
      </dl>
      <CharacterSheetTabs
        panels={{
          status: <StatusSheet />,
          stats: <AbilitySheet />,
          bag: <BagPanel />,
          skills: <SkillsPanel />,
          class: <ClassSheet />,
        }}
      />
    </section>
  );
}
