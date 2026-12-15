import { useEffect, useMemo, useState } from 'react';
import { battleNames, type BattleStartInfo } from '@/domain/battle';
import { useBattleStore } from '@/ui/hooks/useBattleStore';
import { saveBattleLog } from '@/ui/hooks/useBattleLogStore';
import { checkedStats } from '@/domain/skillView';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { buildControls } from './controls';
import { BattleField } from './BattleField';
import { BattleHud } from './BattleHud';
import { TextLog } from './TextLog';
import { SkillBar } from './SkillBar';
import { useBattleControls } from './useBattleControls';
import { BattleResult } from './BattleResult';
import { GrowthSummary } from './GrowthSummary';
import { useBattleGrowth } from './useBattleGrowth';
import { buildBattleView } from './fieldView';
import { useBattleLog } from './useBattleLog';
import { useBattleSample } from './useBattleSample';

/**
 * The battle screen: field with interpolated units, HUD, text log, and the result once the
 * server ends the battle. Shown only while the store has a battle (`phase !== 'idle'`); the
 * view never decides an outcome, it waits for `battle_ended`.
 */
export function BattleScreen({ className }: { className?: string }) {
  const start = useBattleStore((s) => s.start);
  if (!start) return null;
  return <Battle key={start.battle_id} start={start} className={className} />;
}

function Battle({ start, className }: { start: BattleStartInfo; className?: string }) {
  // Field selectors: the whole store would re-render this screen for any change, including actions.
  const phase = useBattleStore((s) => s.phase);
  const current = useBattleStore((s) => s.current);
  const frames = useBattleStore((s) => s.frames);
  const end = useBattleStore((s) => s.end);
  const tameAttempts = useBattleStore((s) => s.tameAttempts);
  const clear = useBattleStore((s) => s.clear);
  const { data: snapshot } = useSnapshot();
  const names = useMemo(
    () => battleNames(start, { playerName: snapshot?.character.name, army: snapshot?.army.units }),
    [start, snapshot?.character.name, snapshot?.army.units],
  );
  // The picture trails the newest frame by a small delay and is blended by server tick (no arrival jitter).
  const sample = useBattleSample(frames, start.tick_ms);
  const view = useMemo(
    () =>
      sample
        ? buildBattleView(start, sample.previous, sample.current, sample.t, tameAttempts, names, {
            history: frames.map((f) => f.frame),
            tickMs: start.tick_ms,
          })
        : null,
    [start, sample, tameAttempts, names, frames],
  );
  const log = useBattleLog(start, current, names);
  // Keep the text log once the battle ends: the play log's summary line expands to it.
  useEffect(() => {
    if (phase === 'ended') saveBattleLog(start.battle_id, log);
  }, [phase, start.battle_id, log]);
  const growth = useBattleGrowth(start.battle_id);
  // Remember whether an enemy fled: it may leave the frame before the result arrives.
  const [fledSeen, setFledSeen] = useState(false);
  const fleeingNow = view?.units.some((u) => u.fleeing && u.side === 'hostile') ?? false;
  if (fleeingNow && !fledSeen) setFledSeen(true);
  const player = view?.units.find((u) => u.isPlayer) ?? null;
  const controls = useBattleControls(start.battle_id, player?.pos ?? null);
  const skills = snapshot?.catalog
    ? { defs: snapshot.catalog.skills, stats: checkedStats(snapshot.character) }
    : undefined;
  const active = phase === 'active';
  const buttons = useMemo(
    () => buildControls(start, current, player?.id ?? null, skills),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- skills is rebuilt each render; its source objects are the real deps
    [start, current, player?.id, snapshot?.catalog, snapshot?.character],
  );
  const lastAttempt = tameAttempts.at(-1);

  return (
    <section aria-label="전투 화면" className={`relative flex min-h-0 flex-col ${className ?? ''}`}>
      <div className="relative min-h-0 flex-1 p-2">
        {view ? (
          <BattleField
            view={view}
            moveTarget={controls.target}
            onMoveTo={
              active
                ? ([x, y]) => controls.send({ action_id: 'move_unit', to: { x, y } })
                : undefined
            }
          />
        ) : (
          <p className="m-auto text-neutral-400">전투 준비 중…</p>
        )}
        {phase === 'ended' && end && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/60 p-3">
            <BattleResult end={end} fledEnemies={fledSeen} onDismiss={clear}>
              <GrowthSummary
                rows={growth}
                army={snapshot?.army.units ?? []}
                unitSkills={snapshot?.catalog?.unit_skills}
              />
            </BattleResult>
          </div>
        )}
      </div>
      <BattleHud
        start={start}
        frame={sample?.current ?? null}
        player={player}
        ended={phase === 'ended'}
      />
      {active && (
        <SkillBar
          buttons={buttons}
          pending={controls.pending}
          manual={controls.manual}
          error={controls.error}
          onUse={(b) => b.draft && controls.send(b.draft)}
          onAuto={() => controls.send({ action_id: 'set_auto' })}
        />
      )}
      {lastAttempt && (
        <p role="status" className="px-2 text-sm">
          포획 시도: {lastAttempt.success ? '성공' : '실패'}
        </p>
      )}
      <ul className="sr-only" aria-label="유닛 상태">
        {view?.units.map((u) => (
          <li key={u.id}>{u.description}</li>
        ))}
      </ul>
      <TextLog lines={log} className="max-h-24 shrink-0 px-2 pb-2 lg:max-h-36" />
    </section>
  );
}
