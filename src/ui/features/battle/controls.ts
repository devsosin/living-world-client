import {
  draftOf,
  reasonText,
  SHORTCUTS,
  type BattleActionCandidate,
  type BattleFrame,
  type BattleInputDraft,
  type BattleStartInfo,
} from '@/domain/battle';
import { skillName, statLabel } from '@/domain/labels';
import type { SkillDef } from '@/domain/skills';
import { unmetRequirements, unusableReason } from '@/domain/skillView';
import type { Stats } from '@/domain/stats';
import type { EntityId } from '@/domain/types';

/** One control button, ready to render. `draft` is sent only when `enabled`. */
export interface ControlButton {
  key: string;
  label: string;
  shortcut: string;
  /** From the server's candidate; false also when the server sent none. */
  enabled: boolean;
  /** Why it is off, in words (server reason, cooldown shown by the server's own numbers). */
  hint: string | null;
  /** Remaining cooldown in seconds, from the player's frame data. */
  cooldownSeconds: number | null;
  draft: BattleInputDraft | null;
  /** Skill buttons: the catalog's kind and hashed icon (the taming button has none). */
  skill: { kind: string; icon?: string } | null;
}

/** Discovered skills (snapshot catalog) and the stats their requirements are checked against. */
export interface SkillContext {
  defs: readonly SkillDef[];
  stats: Stats;
}

const labelOf = (c: BattleActionCandidate, skills?: SkillContext): string => {
  if (c.action_id === 'tame') return skillName('tame');
  return skills?.defs.find((d) => d.id === c.skill_id)?.name ?? skillName(c.skill_id);
};

/** "공격 10 필요": why a skill is off, from its public stat requirements (display only; the server decides). */
function requirementHint(c: BattleActionCandidate, skills?: SkillContext): string | null {
  const def = skills?.defs.find((d) => d.id === c.skill_id);
  if (!def || !skills) return null;
  const unmet = unmetRequirements(def, skills.stats);
  return unmet.length
    ? unmet.map((u) => `${statLabel(u.stat)} ${u.needed} 필요`).join(' · ')
    : null;
}

/** Why a disabled button is off: the missing weapon, else unmet stats, else the server's reason. */
function disabledHint(c: BattleActionCandidate, skills?: SkillContext): string {
  const def = skills?.defs.find((d) => d.id === c.skill_id);
  return (
    (def && unusableReason(def)) ||
    requirementHint(c, skills) ||
    reasonText(c.reason, def?.requires_weapon)
  );
}

function skillOf(c: BattleActionCandidate, skills?: SkillContext): ControlButton['skill'] {
  if (c.action_id === 'tame') return null;
  const def = skills?.defs.find((d) => d.id === c.skill_id);
  return { kind: def?.kind ?? 'active', ...(def?.icon ? { icon: def.icon } : {}) };
}

/**
 * The foe to aim at: the nearest of the server's usable `targets` to the player in the latest frame
 * (display choice only; the server re-checks range and everything else). Without positions, the first.
 */
export function nearestTarget(
  targets: readonly EntityId[],
  frame: BattleFrame | null,
  playerId: EntityId | null,
): EntityId | undefined {
  const me = frame?.units.find((u) => u.id === playerId)?.pos;
  if (!me || !frame) return targets[0];
  let best: EntityId | undefined;
  let bestDist = Infinity;
  for (const id of targets) {
    const pos = frame.units.find((u) => u.id === id)?.pos;
    const d = pos ? Math.hypot(pos[0] - me[0], pos[1] - me[1]) : Infinity;
    if (best === undefined || d < bestDist) [best, bestDist] = [id, d];
  }
  return best;
}

const cooldownKey = (c: BattleActionCandidate): string =>
  c.action_id === 'tame' ? 'tame' : (c.skill_id ?? '');

/**
 * One button per skill (and one for taming), from the latest frame, however many foes there are. Whether each is usable is
 * the server's `available_actions` verbatim; MP, range and cooldown are never computed here.
 * Without candidates (none sent yet) every button is off.
 */
export function buildControls(
  start: BattleStartInfo,
  frame: BattleFrame | null,
  playerId: EntityId | null,
  skills?: SkillContext,
): ControlButton[] {
  const candidates = frame?.available_actions ?? [];
  const player = frame?.units.find((u) => u.id === playerId);
  return candidates.map((c, i) => {
    const cd = player?.cd.find((x) => x.skill === cooldownKey(c));
    const cooldownSeconds = cd ? (cd.ticks * start.tick_ms) / 1000 : null;
    return {
      key: `${c.action_id}:${cooldownKey(c)}`,
      label: labelOf(c, skills),
      shortcut: SHORTCUTS[i] ?? '',
      enabled: c.enabled,
      hint: c.enabled ? null : disabledHint(c, skills),
      cooldownSeconds,
      draft: c.enabled ? draftOf(c, nearestTarget(c.targets ?? [], frame, playerId)) : null,
      skill: skillOf(c, skills),
    };
  });
}
