/** Mock-only battle numbers (design hypotheses, docs 05-combat; the real ones live on the server). */
export const TICK_MS = 200;
export const MAX_TICKS = 150;
export const MAP = { width: 24, height: 16 } as const;
export const MOVE_PER_TICK = 0.6; // 3 units/s
export const MELEE_RANGE = 1.5;
export const TAME_RANGE = 2.0;
export const FLEE_MARGIN = 1.5;
export const ATTACK_DAMAGE = { player: 6, wolf: 4 } as const;
export const HIT_CHANCE = 0.8;
export const FIREBALL = { range: 6, mp: 12, cooldownTicks: 25, damage: 9 } as const;
/** Shield guard: no MP, the wolf's hits do half damage for a while. */
export const GUARD = { cooldownTicks: 20, durationTicks: 8, damageRatio: 0.5 } as const;
export const TAME_COOLDOWN_TICKS = 15;
/** Tame succeeds at or below this share of the target's max HP (deterministic in the mock). */
export const TAME_HP_RATIO = 0.5;

/** Small seeded PRNG (mulberry32): the same seed always gives the same battle. */
export function createRng(seed: number): () => number {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export const dist = (a: readonly [number, number], b: readonly [number, number]): number =>
  Math.hypot(a[0] - b[0], a[1] - b[1]);

/** One step from `from` toward `to`, not overshooting. */
export function stepToward(
  from: readonly [number, number],
  to: readonly [number, number],
  step: number,
): [number, number] {
  const d = dist(from, to);
  if (d <= step) return [to[0], to[1]];
  return [from[0] + ((to[0] - from[0]) / d) * step, from[1] + ((to[1] - from[1]) / d) * step];
}

export const round2 = (n: number): number => Math.round(n * 100) / 100;
