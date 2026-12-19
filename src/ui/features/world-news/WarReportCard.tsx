import {
  clampPercent,
  factionName,
  warOutcomeLabel,
  warStatusLabel,
  type War,
} from '@/domain/warView';
import type { Faction, WarSide } from '@/domain/world';

interface Props {
  war: War;
  title: string;
  factions: Faction[];
  regionName: (id: string) => string;
  /** Present when the server placed this war on the map (`world.wars[].site`): opens it there. */
  onShowOnMap?: () => void;
}

function SideRow({ side, factions }: { side: WarSide; factions: Faction[] }) {
  const name = factionName(factions, side.faction);
  const morale = clampPercent(side.morale, 100);
  return (
    <li className="flex items-center gap-2">
      <span className="w-20 shrink-0 truncate font-semibold">{name}</span>
      <span className="tabular-nums">병력 {side.troops}</span>
      <span className="tabular-nums text-neutral-400">손실 {side.losses}</span>
      <div
        role="progressbar"
        aria-label={`${name} 사기`}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={morale}
        className="ml-auto h-1.5 w-16 overflow-hidden rounded bg-neutral-700"
      >
        <div className="h-full bg-sky-500" style={{ width: `${morale}%` }} />
      </div>
      <span className="w-14 shrink-0 text-right tabular-nums text-neutral-400">사기 {morale}</span>
    </li>
  );
}

/** One border war: headline of the newest phase (sides, front, result) and the phase-by-phase history. */
export function WarReportCard({ war, title, factions, regionName, onShowOnMap }: Props) {
  const { latest } = war;
  const front = clampPercent(latest.front, 1);
  const [first, second] = latest.sides;
  const change = war.territoryChange;
  return (
    <li id={`war-${war.eventId}`} className="rounded border border-neutral-700 px-2 py-1.5 text-sm">
      <div className="flex items-baseline gap-2">
        <span
          className={`shrink-0 rounded px-1.5 text-xs ${war.ended ? 'bg-neutral-700 text-neutral-200' : 'bg-rose-800 text-white'}`}
        >
          {warStatusLabel(latest.status)}
        </span>
        <span className="font-semibold">{title}</span>
        <span className="ml-auto shrink-0 text-xs text-neutral-400">{latest.phase}단계</span>
      </div>
      <ul aria-label="양측 전황" className="mt-1 flex flex-col gap-0.5 text-xs">
        {latest.sides.map((s) => (
          <SideRow key={s.faction} side={s} factions={factions} />
        ))}
      </ul>
      {first && second && (
        <div className="mt-1 flex items-center gap-2 text-xs text-neutral-400">
          <span className="shrink-0">
            {factionName(factions, first.faction)}{' '}
            <span className="text-neutral-500">(공격) {front}%</span>
          </span>
          <div
            role="progressbar"
            aria-label="전선"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={front}
            aria-valuetext={`전선 ${factionName(factions, first.faction)} ${front}%`}
            className="flex h-1.5 flex-1 overflow-hidden rounded bg-orange-700"
          >
            <div className="h-full bg-sky-500" style={{ width: `${front}%` }} />
          </div>
          <span className="shrink-0">{factionName(factions, second.faction)}</span>
        </div>
      )}
      {war.ended && (
        <p className="mt-1 text-xs">
          <span className="rounded bg-emerald-800 px-1.5 text-white">
            결과 {latest.outcome ? warOutcomeLabel(latest.outcome) : '종료'}
          </span>
          {change && (
            <span className="ml-2 text-neutral-300">
              {regionName(change.regionId)}: {factionName(factions, change.from)} →{' '}
              {factionName(factions, change.to)}
            </span>
          )}
        </p>
      )}
      {onShowOnMap && !war.ended && (
        <button
          type="button"
          onClick={onShowOnMap}
          className="mt-1 min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-xs hover:bg-neutral-700"
        >
          지도에서 보기
        </button>
      )}
      <details className="mt-1 text-xs">
        <summary className="min-h-11 cursor-pointer py-2 text-neutral-400">
          단계별 보고 {war.phases.length}건
        </summary>
        <ol aria-label="단계별 보고" className="flex flex-col gap-1">
          {war.phases.map((p) => (
            <li key={p.seq}>
              <span className="mr-1 rounded bg-neutral-700 px-1.5">{p.phase}단계</span>
              {p.text}
              <span className="ml-1 text-neutral-400">
                ({p.sides.map((s) => `${factionName(factions, s.faction)} ${s.troops}`).join(' · ')}
                )
              </span>
            </li>
          ))}
        </ol>
      </details>
    </li>
  );
}
