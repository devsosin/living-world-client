import { remainingSeconds, type BattleFrame, type BattleStartInfo } from '@/domain/battle';
import { skillName } from '@/domain/labels';
import { Meter } from '@/ui/common/Meter';
import type { HudPlayer } from './hudPlayer';

interface Props {
  start: BattleStartInfo;
  frame: BattleFrame | null;
  player: HudPlayer | null;
  /** Server has ended the battle (result pending dismissal). */
  ended: boolean;
}

function statusText(frame: BattleFrame | null, ended: boolean): string {
  if (ended) return '전투 종료';
  return frame ? '전투 중' : '전투 준비 중…';
}

/** Battle status, tick timer to the cap and the player's HP/MP/cooldowns. */
export function BattleHud({ start, frame, player, ended }: Props) {
  const tick = frame?.tick ?? 0;
  const seconds = remainingSeconds(start, tick);
  return (
    <section aria-label="전투 상태" className="flex flex-col gap-2 p-2 text-sm">
      <div className="flex items-center justify-between gap-2">
        <strong role="status">{statusText(frame, ended)}</strong>
        <span>
          남은 시간 <time>{seconds.toFixed(1)}초</time>
          <span className="text-neutral-400">
            {' '}
            (틱 {tick}/{start.max_ticks})
          </span>
        </span>
      </div>
      <div
        role="progressbar"
        aria-label="틱 상한까지"
        aria-valuemin={0}
        aria-valuemax={start.max_ticks}
        aria-valuenow={tick}
        className="h-1.5 rounded bg-neutral-800"
      >
        <div
          className="h-full rounded bg-amber-400"
          style={{ width: `${Math.min(100, (tick / start.max_ticks) * 100)}%` }}
        />
      </div>
      {player && (
        <>
          <div className="flex gap-3">
            <Meter
              layout="stacked"
              label="HP"
              value={player.hp}
              max={player.maxHp}
              barClass="bg-emerald-400"
            />
            <Meter
              layout="stacked"
              label="MP"
              value={player.mp}
              max={player.maxMp}
              barClass="bg-sky-400"
            />
          </div>
          {player.cooldowns.length > 0 && (
            <ul aria-label="재사용 대기" className="flex flex-wrap gap-2 text-xs">
              {player.cooldowns.map((c) => (
                <li key={c.skill} className="rounded border border-neutral-600 px-2 py-0.5">
                  ⏱ {skillName(c.skill)} {c.ticks}틱 (
                  {((c.ticks * start.tick_ms) / 1000).toFixed(1)}초)
                </li>
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}
