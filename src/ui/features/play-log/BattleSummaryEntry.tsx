import { useId, useState } from 'react';
import { lineText } from '@/domain/battle';
import { battleSummaryText, type LogRow } from '@/domain/logGroups';
import { useBattleLogStore } from '@/ui/hooks/useBattleLogStore';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';

type BattleRow = Extract<LogRow, { type: 'battle' }>;

/**
 * One line per battle, closed by default; a tap opens the full record: the server's wording and
 * the battle view's text log. The live detail is shown once, in the battle view.
 */
export function BattleSummaryEntry({ row }: { row: BattleRow }) {
  const [open, setOpen] = useState(false);
  const id = useId();
  const lines = useBattleLogStore((s) => s.logs[row.battleId]);
  const skills = useSnapshot().data?.catalog?.skills;
  const live = row.ended === null;
  const openReplay = useUiStore((s) => s.openReplay);
  const replayable = row.ended?.payload.replay_available === true;
  const server = [row.encounter, row.ended, ...row.loot].filter((e) => e !== null);
  return (
    <li className="py-1">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={id}
        disabled={live}
        onClick={() => setOpen((v) => !v)}
        className="flex min-h-9 w-full items-baseline gap-2 text-left disabled:cursor-default"
      >
        <span className="shrink-0 rounded bg-amber-700 px-1.5 text-xs text-white">전투</span>
        <span className="font-semibold">{battleSummaryText(row)}</span>
        {!live && (
          <span aria-hidden="true" className="ml-auto shrink-0 text-xs text-neutral-400">
            {open ? '접기 ▲' : '펼치기 ▼'}
          </span>
        )}
      </button>
      {replayable && (
        <button
          type="button"
          onClick={() => openReplay(row.battleId)}
          className="mt-0.5 min-h-9 rounded border border-neutral-500 bg-neutral-800 px-2 text-xs hover:bg-neutral-700"
        >
          다시 보기
        </button>
      )}
      {open && (
        <div id={id} className="mt-1 border-l-2 border-neutral-700 pl-3 text-xs text-neutral-300">
          {server.map((e) => (
            <p key={e.seq} className="whitespace-pre-line">
              {e.text}
            </p>
          ))}
          {lines && lines.length > 0 ? (
            <ol aria-label="전투 기록" className="mt-1">
              {lines.map((l, i) => (
                <li key={i}>
                  <span className="text-neutral-500">[{l.tick}]</span> {lineText(l, skills)}
                </li>
              ))}
            </ol>
          ) : (
            <p className="mt-1 text-neutral-500">상세 전투 기록이 남아 있지 않다.</p>
          )}
        </div>
      )}
    </li>
  );
}
