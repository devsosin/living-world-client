import {
  BattleFocus,
  partnerUnits,
  playerUnitOf,
  fleeZoneWidth,
  MAX_CROWD_POPS,
  MAX_SKILL_BUBBLES,
  pickTop,
  damagePops,
  skillBubbles,
  type SkillBubble,
  hitEffects,
  type DamagePop,
  renderTickOf,
  tameFx,
  unitAnimation,
  type HitEffect,
  type UnitAnimation,
  type UnitAppearance,
  interpolateUnits,
  type BattleFrame,
  type BattleSide,
  type BattleStartInfo,
  attackRangeOf,
  type Cooldown,
  type TameAttempt,
  type UnitState,
  type Vec2,
} from '@/domain/battle';
import type { EntityId } from '@/domain/types';
import { variantView, variantSummary, type VariantView } from '@/domain/variant';

/**
 * Renderer-neutral data for the battle field, like `mapView` for the map: what to draw, with no
 * SVG or React in it. `BattleField` is one renderer; a canvas one can take the same view later.
 */
export interface UnitMarker {
  id: EntityId;
  label: string;
  /** Tamed ally's level, drawn before the name. */
  level?: number;
  side: BattleSide;
  /** The viewer's own player unit. */
  isPlayer: boolean;
  /** Another member's player unit in a joint battle: drawn like the player (body), with its own ring and always-on name. */
  partner: boolean;
  /** Interpolated position in battle-map units. */
  pos: Vec2;
  hp: number;
  maxHp: number;
  hpRatio: number;
  /** Attack range in map units (melee default 1.5). */
  attackRange: number;
  mp: number;
  maxMp: number;
  state: UnitState;
  defeated: boolean;
  casting: boolean;
  fleeing: boolean;
  cooldowns: Cooldown[];
  /** Ticks left on the longest cooldown; 0 when no skill is cooling down. */
  cooldownTicks: number;
  /** Text for assistive tech. */
  description: string;
  /** What the unit looks like; picks its sprite sheet. */
  appearance?: UnitAppearance;
  /** State timing for sprite animation; absent when the caller gave no frame history. */
  animation?: UnitAnimation;
  /** The notable individual's variant; absent for an ordinary one. */
  variant?: VariantView;
}

/** Feedback for a recent tame attempt, drawn at the target. */
export interface TameFlash {
  target: EntityId;
  pos: Vec2;
  /** Tick the attempt's clock starts at (the one before it was reported), for its effect. */
  startTick: number;
  success: boolean;
  text: string;
}

/** The painted field's key: a skirmish's own `setting.front` wins over the terrain. */
function fieldKey(start: BattleStartInfo): string | undefined {
  const { front, terrain } = start.setting ?? {};
  return typeof front === 'string' ? front : typeof terrain === 'string' ? terrain : undefined;
}

export interface BattleFieldView {
  width: number;
  height: number;
  fleeZoneWidth: number;
  /** Background key from the server's `setting.terrain`; absent when it did not send one. */
  terrain?: string;
  units: UnitMarker[];
  flash: TameFlash | null;
  /** Hit effects still playing, drawn over the units. */
  effects: HitEffect[];
  /** Floating damage, crit and miss texts still on screen. */
  pops: DamagePop[];
  /** Skill names a unit just used (`unit_skill_used`), drawn as bubbles over the user. */
  skills: SkillBubble[];
}

/** Frame history and tick period, for animation clocks (`start.tick_ms`). */
export interface AnimationTiming {
  /** Buffered server frames, oldest first. */
  history: readonly BattleFrame[];
  tickMs: number;
}

export const STATE_LABEL: Record<UnitState, string> = {
  idle: '대기',
  moving: '이동',
  attacking: '공격',
  casting: '시전 중',
  defeated: '쓰러짐',
  fleeing: '도주 중',
  withdrawn: '이탈',
};

export const SIDE_LABEL: Record<BattleSide, string> = { allied: '아군', hostile: '적' };

/** A tame attempt is flashed on the field for this many ticks after it happened. */
export const TAME_FLASH_TICKS = 4;

/** Display names by unit id: the given `names` (CLT-76), else "나" for the player and "아군 2" / "적 1" numbered in start order. */
export function unitLabels(
  start: BattleStartInfo,
  names?: ReadonlyMap<EntityId, string>,
): Map<EntityId, string> {
  const count: Record<BattleSide, number> = { allied: 0, hostile: 0 };
  return new Map(
    start.units.map((u) => {
      count[u.side] += 1;
      return [
        u.id,
        names?.get(u.id) ?? (u.is_player ? '나' : `${SIDE_LABEL[u.side]} ${count[u.side]}`),
      ];
    }),
  );
}

/** Draw order: the fallen first, the player last, so the player is never hidden. */
function drawOrder(a: UnitMarker, b: UnitMarker): number {
  const rank = (u: UnitMarker) => (u.isPlayer ? 2 : u.defeated ? 0 : 1);
  return rank(a) - rank(b);
}

export function tameFlash(
  attempts: TameAttempt[],
  previous: BattleFrame | null,
  current: BattleFrame,
  labels: Map<EntityId, string>,
): TameFlash | null {
  const last = attempts.at(-1);
  if (!last || current.tick - last.tick > TAME_FLASH_TICKS) return null;
  // On success the target has already left the frame, so fall back to where it last stood.
  const at = [current, previous]
    .flatMap((f) => f?.units ?? [])
    .find((u) => u.id === last.target)?.pos;
  if (!at) return null;
  const name = labels.get(last.target) ?? '대상';
  return {
    target: last.target,
    pos: at,
    startTick: last.tick - 1,
    success: last.success,
    text: last.success ? `${name} 포획 성공!` : `${name} 포획 실패`,
  };
}

/** The one-shot effect of a tame verdict, played where the target stood. */
function tameEffect(flash: TameFlash, renderTick: number, tickMs: number): HitEffect {
  return {
    key: `tame:${flash.startTick}:${flash.target}`,
    id: tameFx(flash.success),
    target: flash.target,
    pos: flash.pos,
    elapsedMs: Math.max(0, (renderTick - flash.startTick) * tickMs),
  };
}

/** `t` is the 0..1 progress from `previous` to `current`; HP, MP and state are always `current`'s. */
export function buildBattleView(
  start: BattleStartInfo,
  previous: BattleFrame | null,
  current: BattleFrame,
  t: number,
  attempts: TameAttempt[],
  names?: ReadonlyMap<EntityId, string>,
  timing?: AnimationTiming,
  /** The viewing character, to tell their unit from other members' in a joint battle. */
  me?: EntityId | null,
): BattleFieldView {
  const renderTick = renderTickOf(previous, current, t);
  const labels = unitLabels(start, names);
  const flash = tameFlash(attempts, previous, current, labels);
  const info = new Map(start.units.map((u) => [u.id, u]));
  const mineId = playerUnitOf(start, me)?.id;
  const partnerIds = new Set(partnerUnits(start, me).map((u) => u.id));
  const units = interpolateUnits(previous, current, t).flatMap<UnitMarker>((u) => {
    const meta = info.get(u.id);
    if (!meta) return [];
    const label = labels.get(u.id) ?? String(u.id);
    const defeated = u.state === 'defeated' || u.hp <= 0;
    const view = variantView(meta.variant);
    const variant = view?.notable ? view : undefined;
    return [
      {
        id: u.id,
        label,
        level: meta.level,
        side: meta.side,
        isPlayer: u.id === mineId,
        partner: partnerIds.has(u.id),
        pos: u.pos,
        hp: u.hp,
        maxHp: meta.max_hp,
        hpRatio: meta.max_hp > 0 ? Math.min(1, Math.max(0, u.hp / meta.max_hp)) : 0,
        attackRange: attackRangeOf(meta),
        mp: u.mp,
        maxMp: meta.max_mp,
        state: u.state,
        defeated,
        casting: u.state === 'casting',
        fleeing: !defeated && u.state === 'fleeing',
        cooldowns: u.cd,
        cooldownTicks: u.cd.reduce((m, c) => Math.max(m, c.ticks), 0),
        description: `${SIDE_LABEL[meta.side]} ${label}: HP ${u.hp}/${meta.max_hp}, 사거리 ${attackRangeOf(meta)}, ${STATE_LABEL[u.state]}${variant ? `, 특이한 개체 ${variantSummary(variant)}${variant.traits.length ? ` (${variant.traits.map((t) => t.name).join(', ')})` : ''}` : ''}`,
        variant,
        appearance: meta.appearance,
        animation:
          (timing && unitAnimation(u.id, timing.history, current, renderTick, timing.tickMs)) ||
          undefined,
      },
    ];
  });
  const focus = new BattleFocus(start, me);
  const posOf = (id: EntityId) => units.find((u) => u.id === id)?.pos;
  const playerPos = focus.playerId === undefined ? undefined : posOf(focus.playerId);
  return {
    width: start.map.width,
    height: start.map.height,
    fleeZoneWidth: fleeZoneWidth(start),
    ...(fieldKey(start) ? { terrain: fieldKey(start) } : {}),
    units: units.sort(drawOrder),
    flash,
    effects: timing
      ? [
          ...hitEffects(timing.history, current, renderTick, timing.tickMs, (id) => info.get(id)),
          ...(flash ? [tameEffect(flash, renderTick, timing.tickMs)] : []),
        ]
      : [],
    pops: timing
      ? pickTop(
          damagePops(timing.history, current, renderTick, timing.tickMs),
          (p) => focus.popRank(p.target, p.kind),
          focus.crowd ? MAX_CROWD_POPS : Number.POSITIVE_INFINITY,
        )
      : [],
    skills: timing
      ? pickTop(
          skillBubbles(timing.history, current, renderTick, timing.tickMs),
          (b) => focus.bubbleRank(b.unit, posOf(b.unit) ?? b.pos, playerPos),
          MAX_SKILL_BUBBLES,
        )
      : [],
  };
}
