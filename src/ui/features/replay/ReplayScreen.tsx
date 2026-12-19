import { useEffect, useMemo, useReducer, useRef, type CSSProperties } from 'react';
import {
  REPLAY_SPEEDS,
  ReplayPlayer,
  battleNames,
  clockText,
  isJointBattle,
  sideCounts,
  skillLabeler,
  type BattleReplay,
  type ReplaySpeed,
} from '@/domain/battle';
import { SkillLabelContext } from '@/ui/hooks/skillLabelContext';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useBattleReplay } from '@/ui/hooks/useReplay';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { usePartyNames } from '@/ui/hooks/usePartyNames';
import { ReplayCanvas } from './ReplayCanvas';

const btn =
  'min-h-11 min-w-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * 다시 보기 (design/31, CLT-115): a stored battle played back on the canvas renderer. Opened from the
 * play log's battle line or the record list. Nothing here decides anything: it only plays what the
 * server stored, with play/pause, speed and a scrubber.
 */
export function ReplayScreen() {
  const battleId = useUiStore((s) => s.replayBattleId);
  const close = useUiStore((s) => s.closeReplay);
  const query = useBattleReplay(battleId);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (battleId !== null) closeRef.current?.focus();
  }, [battleId]);
  const catalog = useSnapshot().data?.catalog;
  const skillLabel = useMemo(() => skillLabeler(catalog), [catalog]);
  if (battleId === null) return null;
  const result = query.data;
  return (
    <SkillLabelContext value={skillLabel}>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="replay-title"
        onKeyDown={(e) => e.key === 'Escape' && close()}
        className="fixed inset-0 z-40 flex flex-col gap-2 overflow-y-auto bg-neutral-950 p-3"
      >
        <div className="flex items-center gap-2">
          <h2 id="replay-title" className="flex-1 text-base font-semibold">
            다시 보기 — 기록된 전투입니다
          </h2>
          <button ref={closeRef} type="button" onClick={close} className={btn}>
            닫기
          </button>
        </div>
        {query.isPending ? (
          <p role="status" className="text-neutral-300">
            전투 기록을 불러오는 중…
          </p>
        ) : query.isError || !result ? (
          <p role="alert" className="text-red-300">
            전투 기록을 불러오지 못했습니다.
          </p>
        ) : result.kind === 'unsupported' ? (
          <p role="alert" className="text-amber-200">
            더 이상 재생할 수 없습니다.
          </p>
        ) : (
          <ReplayPlayerView
            key={battleId}
            replay={result.replay}
            ruleOutdated={result.ruleOutdated}
          />
        )}
      </div>
    </SkillLabelContext>
  );
}

function ReplayPlayerView({
  replay,
  ruleOutdated,
}: {
  replay: BattleReplay;
  ruleOutdated: boolean;
}) {
  const player = useMemo(() => new ReplayPlayer(replay), [replay]);
  const [, rerender] = useReducer((n: number) => n + 1, 0);
  const { start } = replay;
  const { me, members } = usePartyNames();
  const myName = useSnapshot().data?.character.name;
  const joint = isJointBattle(start);
  const names = useMemo(
    () => (joint ? battleNames(start, { playerName: myName, me, members }) : undefined),
    [joint, start, myName, me, members],
  );
  const counts = sideCounts(player);
  const tick = Math.floor(player.tick);
  const last = player.lastTick;
  return (
    <>
      {ruleOutdated && (
        <p
          data-testid="rule-outdated"
          className="w-fit rounded bg-amber-900 px-2 py-0.5 text-xs text-amber-100"
        >
          옛 규칙 버전 기록 — 그때 규칙 그대로 재생합니다
        </p>
      )}
      {joint && (
        <p
          data-testid="joint-replay"
          className="w-fit rounded bg-teal-900 px-2 py-0.5 text-xs text-teal-100"
        >
          공동 전투 기록 — 파티원 {start.units.filter((u) => u.is_player).length}명 · 금색 테두리가
          나, 청록 테두리가 동료
        </p>
      )}
      <div
        style={{ '--field-ar': `${start.map.width} / ${start.map.height}` } as CSSProperties}
        className="relative max-h-[60dvh] w-full [aspect-ratio:var(--field-ar)] lg:mx-auto lg:max-w-4xl"
      >
        <ReplayCanvas player={player} onProgress={rerender} me={me} names={names} />
      </div>
      <p role="status" aria-live="off" className="text-sm tabular-nums text-neutral-300">
        아군 {counts.allied}명 · 적 {counts.hostile}명 생존
      </p>
      <div className="flex flex-col gap-2 lg:mx-auto lg:w-full lg:max-w-4xl">
        <input
          type="range"
          aria-label="재생 위치"
          aria-valuetext={`틱 ${tick} / ${last}`}
          min={0}
          max={last}
          step={1}
          value={tick}
          onChange={(e) => {
            player.seek(Number(e.target.value));
            rerender();
          }}
          className="h-11 w-full"
        />
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (player.playing) player.pause();
              else player.play();
              rerender();
            }}
            className={btn}
          >
            {player.playing ? '일시정지' : player.ended ? '처음부터' : '재생'}
          </button>
          <span className="tabular-nums text-sm text-neutral-300">
            {clockText(tick, start.tick_ms)} / {clockText(last, start.tick_ms)} (틱 {tick}/{last})
          </span>
          <div role="group" aria-label="재생 속도" className="ml-auto flex gap-1">
            {REPLAY_SPEEDS.map((s: ReplaySpeed) => (
              <button
                key={s}
                type="button"
                aria-pressed={player.speed === s}
                onClick={() => {
                  player.speed = s;
                  rerender();
                }}
                className={`${btn} ${player.speed === s ? 'border-amber-400 text-amber-200' : ''}`}
              >
                {s}배
              </button>
            ))}
          </div>
        </div>
      </div>
    </>
  );
}
