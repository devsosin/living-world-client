import type { Unit } from '../army';
import { speciesName } from '../labels';
import type { EntityId } from '../types';
import type { BattleStartInfo, BattleUnitInfo } from './types';

/** What the client knows besides the battle start info; the server sends no display name yet (CLT-76). */
export interface NameSources {
  /** The player character's name. */
  playerName?: string;
  /** Army units: tamed monsters and mercenaries keep their id into the battle. */
  army?: readonly Pick<Unit, 'id' | 'name'>[];
  /** Joint battle: the viewing character and the party's members (`snapshot.party.members`), to name the other players. */
  me?: EntityId;
  members?: readonly { character_ref: EntityId; name: string }[];
}

/** A player unit: the viewer is "나" without a name, another member is named from the party list. */
function playerName(u: BattleUnitInfo, src: NameSources): string {
  if (u.owner !== undefined && src.me !== undefined && u.owner !== src.me)
    return src.members?.find((m) => m.character_ref === u.owner)?.name ?? '동료';
  return src.playerName ?? '나';
}

function baseName(u: BattleUnitInfo, src: NameSources): string {
  if (u.is_player) return playerName(u, src);
  // A notable individual is known by its title ("외눈 늑대"), allies and enemies alike.
  if (u.variant?.title) return u.variant.title;
  const fromArmy = u.side === 'allied' ? src.army?.find((a) => a.id === u.id)?.name : undefined;
  if (fromArmy) return fromArmy;
  const species = u.appearance?.species;
  if (species) return speciesName(species);
  if (u.appearance?.mercenary) return '용병';
  return u.side === 'allied' ? '아군' : '적';
}

/**
 * Display name per unit id. The same name on several units of one side gets " 1", " 2" in start order so two
 * wolves can be told apart; the player is never numbered.
 */
export function battleNames(start: BattleStartInfo, src: NameSources = {}): Map<EntityId, string> {
  const base = start.units.map((u) => [u, baseName(u, src)] as const);
  const total = new Map<string, number>();
  const key = (u: BattleUnitInfo, n: string) => `${u.side}|${n}`;
  for (const [u, n] of base)
    if (!u.is_player) total.set(key(u, n), (total.get(key(u, n)) ?? 0) + 1);
  const seen = new Map<string, number>();
  return new Map(
    base.map(([u, n]) => {
      if (u.is_player || (total.get(key(u, n)) ?? 0) < 2) return [u.id, n];
      const k = (seen.get(key(u, n)) ?? 0) + 1;
      seen.set(key(u, n), k);
      return [u.id, `${n} ${k}`];
    }),
  );
}
