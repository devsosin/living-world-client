import type { Unit } from '@/domain/army';
import { MOCK_UNIT_SKILLS } from './phase2/catalog';
import { confirm, type Ctx } from './worldState';

/** Level 1 captive: growth numbers a fresh server unit would carry (design/26). */
export const newGrowth = (): Pick<
  Unit,
  'level' | 'xp' | 'xp_to_next' | 'level_cap' | 'bond' | 'skills'
> => ({ level: 1, xp: 0, xp_to_next: 50, level_cap: 4, bond: 20 });

const XP_PER_LEVEL = [0, 50, 150, 300];

/**
 * Dev/test shortcut: the army's tamed monsters finished a battle. Each gets XP (a level up and the
 * species skill when it crosses level 3) and +2 bond; one at its cap gets `capped`. The server does
 * this settlement; the mock only replays the events in the server's order.
 */
export function growTamed({ state }: Ctx, amount = 120): boolean {
  const tamed = state.units.filter((u) => u.kind.type === 'captured_monster' && u.level);
  for (const unit of tamed) {
    const level = unit.level ?? 1;
    const cap = unit.level_cap ?? level;
    if (level >= cap) {
      confirm(
        state,
        {
          kind: 'unit_xp_gained',
          payload: { unit_id: unit.id, amount: 0, xp: unit.xp ?? 0, level, capped: true },
        },
        `${unit.name}는 더 성장하려면 주인의 레벨이 필요하다.`,
      );
      continue;
    }
    unit.xp = (unit.xp ?? 0) + amount;
    confirm(
      state,
      {
        kind: 'unit_xp_gained',
        payload: { unit_id: unit.id, amount, xp: unit.xp, level, capped: false },
      },
      `${unit.name}가 경험치 ${amount} 를 얻었다.`,
    );
    let now = level;
    while (now < cap && unit.xp >= (XP_PER_LEVEL[now] ?? Infinity)) now += 1;
    if (now > level) levelUp(state, unit, level, now, cap);
    else unit.xp_to_next = (XP_PER_LEVEL[level] ?? 0) - unit.xp;
    unit.bond = Math.min(100, (unit.bond ?? 0) + 2);
    confirm(
      state,
      {
        kind: 'bond_changed',
        payload: { unit_id: unit.id, delta: 2, bond: unit.bond, reason: 'battle_won' },
      },
      `${unit.name}와 더 가까워졌다.`,
    );
  }
  return tamed.length > 0;
}

function levelUp(state: Ctx['state'], unit: Unit, from: number, to: number, cap: number): void {
  unit.level = to;
  unit.stats = {
    ...unit.stats,
    max_hp: unit.stats.max_hp + 8 * (to - from),
    attack: unit.stats.attack + (to - from),
  };
  unit.hp = unit.stats.max_hp;
  if (to >= cap) delete unit.xp_to_next;
  else unit.xp_to_next = (XP_PER_LEVEL[to] ?? 0) - (unit.xp ?? 0);
  const learned = MOCK_UNIT_SKILLS.filter(
    (s) =>
      s.species === unit.species &&
      s.unlock_level > from &&
      s.unlock_level <= to &&
      !unit.skills?.includes(s.id),
  );
  confirm(
    state,
    {
      kind: 'unit_level_up',
      payload: {
        unit_id: unit.id,
        from,
        to,
        stats: unit.stats,
        ...(learned.length ? { new_skills: learned.map((s) => s.id) } : {}),
      },
    },
    `${unit.name}가 레벨 ${to} 이 되었다.`,
  );
  for (const skill of learned) {
    unit.skills = [...(unit.skills ?? []), skill.id];
    confirm(
      state,
      { kind: 'unit_skill_unlocked', payload: { unit_id: unit.id, skill: skill.id } },
      `${unit.name}가 ${skill.name}을 익혔다.`,
    );
  }
}
