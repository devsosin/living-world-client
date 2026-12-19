import { memo, type CSSProperties, useCallback, useEffect, useMemo, useState } from 'react';
import {
  battleNames,
  isJointBattle,
  isOut,
  jointRoster,
  playerUnitOf,
  skillLabeler,
  type BattleFrame,
  type BattleStartInfo,
} from '@/domain/battle';
import type { EntityId } from '@/domain/types';
import { useBattleStore } from '@/ui/hooks/useBattleStore';
import { saveBattleLog } from '@/ui/hooks/useBattleLogStore';
import { checkedStats } from '@/domain/skillView';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { buildControls, type ControlButton } from './controls';
import { BattleField } from './BattleField';
import { CanvasField } from './CanvasField';
import { fieldRendererFor } from './fieldRenderer';
import { BattleHud } from './BattleHud';
import { hudPlayerOf } from './hudPlayer';
import { SkillLabelContext } from '@/ui/hooks/skillLabelContext';
import { TextLog } from './TextLog';
import { SkillBar } from './SkillBar';
import { useBattleControls } from './useBattleControls';
import { BattleResult } from './BattleResult';
import { GrowthSummary } from './GrowthSummary';
import { SkirmishBanner } from './SkirmishBanner';
import { useBattleGrowth } from './useBattleGrowth';
import { buildBattleView, SIDE_LABEL, STATE_LABEL, unitLabels } from './fieldView';
import { useBattleLog } from './useBattleLog';
import { useBattleSample } from './useBattleSample';
import { VariantLegend } from './VariantLegend';
import { PartyRoster } from './PartyRoster';
import { usePartyNames } from '@/ui/hooks/usePartyNames';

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

/**
 * Everything here changes once per server frame (about 5 per second). Only `LiveField` runs at
 * display rate (interpolation), so the HUD, skill bar, log and unit list are not re-rendered 60
 * times a second.
 */
function Battle({ start, className }: { start: BattleStartInfo; className?: string }) {
  // Field selectors: the whole store would re-render this screen for any change, including actions.
  const phase = useBattleStore((s) => s.phase);
  const current = useBattleStore((s) => s.current);
  const end = useBattleStore((s) => s.end);
  const clear = useBattleStore((s) => s.clear);
  const { data: snapshot } = useSnapshot();
  const { me, nameOf, members } = usePartyNames();
  const names = useMemo(
    () =>
      battleNames(start, {
        playerName: snapshot?.character.name,
        army: snapshot?.army.units,
        me,
        members,
      }),
    [start, snapshot?.character.name, snapshot?.army.units, me, members],
  );
  const skillLabel = useMemo(() => skillLabeler(snapshot?.catalog), [snapshot?.catalog]);
  const log = useBattleLog(start, current, names);
  // Keep the text log once the battle ends: the play log's summary line expands to it.
  useEffect(() => {
    if (phase === 'ended') saveBattleLog(start.battle_id, log);
  }, [phase, start.battle_id, log]);
  const growth = useBattleGrowth(start.battle_id);
  // Remember whether an enemy fled: it may leave the frame before the result arrives.
  const [fledSeen, setFledSeen] = useState(false);
  const hostile = useMemo(
    () => new Set(start.units.filter((u) => u.side === 'hostile').map((u) => u.id)),
    [start.units],
  );
  const fleeingNow = current?.units.some((u) => u.state === 'fleeing' && hostile.has(u.id));
  if (fleeingNow && !fledSeen) setFledSeen(true);
  const joint = useMemo(() => isJointBattle(start), [start]);
  const playerId = useMemo(() => playerUnitOf(start, me)?.id ?? null, [start, me]);
  const hudPlayer = useMemo(() => hudPlayerOf(start, current, me), [start, current, me]);
  const roster = useMemo(
    () => (joint ? jointRoster(start, current, me, (u) => names.get(u.id) ?? '동료') : []),
    [joint, start, current, me, names],
  );
  // Joint battle: my character fell or left; the others fight on and I only watch (no input is offered).
  const mineOut = joint && isOut(current?.units.find((u) => u.id === playerId)?.state);
  const controls = useBattleControls(
    start.battle_id,
    hudPlayer?.pos ?? null,
    snapshot?.catalog?.skills,
  );
  const { send } = controls;
  const skills = snapshot?.catalog
    ? { defs: snapshot.catalog.skills, stats: checkedStats(snapshot.character) }
    : undefined;
  const active = phase === 'active';
  // A fight in a dungeon room: the field is the dungeon's and the result goes back to the run.
  const inDungeon = start.setting?.terrain === 'dungeon';
  const boss = inDungeon && snapshot?.dungeon?.current_room.kind === 'boss';
  const buttons = useMemo(
    () => buildControls(start, current, playerId, skills),
    // eslint-disable-next-line react-hooks/exhaustive-deps -- skills is rebuilt each render; its source objects are the real deps
    [start, current, playerId, snapshot?.catalog, snapshot?.character],
  );
  const onUse = useCallback((b: ControlButton) => b.draft && send(b.draft), [send]);
  const onAuto = useCallback(() => send({ action_id: 'set_auto' }), [send]);
  const onMoveTo = useMemo(
    () =>
      active && !mineOut
        ? ([x, y]: readonly [number, number]) => send({ action_id: 'move_unit', to: { x, y } })
        : undefined,
    [active, mineOut, send],
  );

  return (
    <SkillLabelContext value={skillLabel}>
      <section
        aria-label="전투 화면"
        className={`relative flex min-h-0 flex-col ${className ?? ''}`}
      >
        {inDungeon && (
          <p
            className={`px-3 pt-2 text-sm font-semibold ${boss ? 'text-red-300' : 'text-neutral-300'}`}
          >
            {boss ? '던전 · 우두머리 전투' : '던전 · 전투'}
          </p>
        )}
        {/* Phone: the box is as tall as the field's aspect ratio needs, so the controls sit right under
          it (no empty band). lg and up: the field takes the free height. */}
        <div className="relative min-h-0 p-2 max-lg:shrink-0 lg:flex-1">
          <div
            style={{ '--field-ar': `${start.map.width} / ${start.map.height}` } as CSSProperties}
            data-testid="battle-field-box"
            className="relative h-full max-lg:h-auto max-lg:[aspect-ratio:var(--field-ar)]"
          >
            <LiveField
              start={start}
              names={names}
              moveTarget={controls.target}
              onMoveTo={onMoveTo}
              me={me}
            />
          </div>
          {phase === 'ended' && end && (
            // A joint result is long (reward + contribution bars): it gets the whole screen instead of the field box.
            <div
              className={`${end.party ? 'fixed z-30' : 'absolute'} inset-0 flex items-center justify-center bg-black/60 p-3`}
            >
              <BattleResult
                end={end}
                fledEnemies={fledSeen}
                me={me}
                nameOf={nameOf}
                inDungeon={inDungeon}
                catalog={snapshot?.catalog}
                onDismiss={clear}
              >
                {start.setting?.front !== undefined && <SkirmishBanner type={end.result.type} />}
                <GrowthSummary
                  rows={growth}
                  army={snapshot?.army.units ?? []}
                  unitSkills={snapshot?.catalog?.unit_skills}
                />
              </BattleResult>
            </div>
          )}
        </div>
        <BattleHud start={start} frame={current} player={hudPlayer} ended={phase === 'ended'} />
        {joint && <PartyRoster members={roster} />}
        {active && mineOut && (
          <p role="status" className="px-2 pb-1 text-sm text-amber-200">
            내 캐릭터는 전투에서 빠졌습니다. 동료의 전투를 지켜보는 중입니다.
          </p>
        )}
        {active && !mineOut && (
          <SkillBar
            joint={joint}
            buttons={buttons}
            pending={controls.pending}
            manual={controls.manual}
            error={controls.error}
            onUse={onUse}
            onAuto={onAuto}
          />
        )}
        <VariantLegend start={start} names={names} traitDefs={snapshot?.catalog?.unit_traits} />
        <TameStatus />
        <UnitList start={start} frame={current} names={names} />
        <TextLog lines={log} className="max-h-24 shrink-0 px-2 pb-2 lg:max-h-36" />
      </section>
    </SkillLabelContext>
  );
}

/** The field, the one part drawn at display rate: it blends two server frames by the render clock. */
const LiveField = memo(function LiveField(props: FieldProps) {
  return fieldRendererFor(props.start.units.length) === 'canvas' ? (
    <CanvasField {...props} />
  ) : (
    <SvgLiveField {...props} />
  );
});

interface FieldProps {
  start: BattleStartInfo;
  names: ReadonlyMap<EntityId, string>;
  moveTarget: readonly [number, number] | null;
  onMoveTo?: (to: readonly [number, number]) => void;
  /** The viewing character (joint battle). */
  me?: EntityId;
}

function SvgLiveField({ start, names, moveTarget, onMoveTo, me }: FieldProps) {
  const frames = useBattleStore((s) => s.frames);
  const tameAttempts = useBattleStore((s) => s.tameAttempts);
  // The picture trails the newest frame by a small delay and is blended by server tick (no arrival jitter).
  const sample = useBattleSample(frames, start.tick_ms);
  const history = useMemo(() => frames.map((f) => f.frame), [frames]);
  const view = useMemo(
    () =>
      sample
        ? buildBattleView(
            start,
            sample.previous,
            sample.current,
            sample.t,
            tameAttempts,
            names,
            {
              history,
              tickMs: start.tick_ms,
            },
            me,
          )
        : null,
    [start, sample, tameAttempts, names, history, me],
  );
  return view ? (
    <BattleField view={view} moveTarget={moveTarget} onMoveTo={onMoveTo} />
  ) : (
    <p className="m-auto text-neutral-400">전투 준비 중…</p>
  );
}

function TameStatus() {
  const lastAttempt = useBattleStore((s) => s.tameAttempts.at(-1));
  return lastAttempt ? (
    <p role="status" className="px-2 text-sm">
      포획 시도: {lastAttempt.success ? '성공' : '실패'}
    </p>
  ) : null;
}

/** Largest fight whose every unit gets a screen-reader line. */
const UNIT_LIST_MAX = 64;

/** Screen-reader list of every unit's state, from the newest frame (a count only in a big fight). */
const UnitList = memo(function UnitList({
  start,
  frame,
  names,
}: {
  start: BattleStartInfo;
  frame: BattleFrame | null;
  names: ReadonlyMap<EntityId, string>;
}) {
  const lines = useMemo(() => {
    // A big fight: listing every unit would rebuild thousands of nodes per frame; the player and a count stand in.
    if (start.units.length > UNIT_LIST_MAX) return [];
    const info = new Map(start.units.map((u) => [u.id, u]));
    const labels = unitLabels(start, names);
    return (frame?.units ?? []).flatMap((fu) => {
      const meta = info.get(fu.id);
      if (!meta) return [];
      const label = labels.get(fu.id) ?? String(fu.id);
      return [
        {
          id: fu.id,
          text: `${SIDE_LABEL[meta.side]} ${label}: HP ${fu.hp}/${meta.max_hp}, ${STATE_LABEL[fu.state]}`,
        },
      ];
    });
  }, [start, frame, names]);
  const summary = useMemo(() => {
    if (start.units.length <= UNIT_LIST_MAX) return null;
    const alive = (frame?.units ?? []).filter((u) => u.state !== 'defeated' && u.hp > 0);
    const hostile = new Set(start.units.filter((u) => u.side === 'hostile').map((u) => u.id));
    const foes = alive.filter((u) => hostile.has(u.id)).length;
    return `아군 ${alive.length - foes}명, 적 ${foes}명 생존`;
  }, [start, frame]);
  return (
    <ul className="sr-only" aria-label="유닛 상태">
      {summary && <li>{summary}</li>}
      {lines.map((l) => (
        <li key={l.id}>{l.text}</li>
      ))}
    </ul>
  );
});
