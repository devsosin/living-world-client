import { itemLabel } from '../labels';
import type { BattleResult } from './types';

type Victory = Extract<BattleResult, { type: 'victory' }>;

/** Reward lines of a victory: zero amounts are left out; nothing at all reads as one sentence. */
export function rewardLines(
  result: Omit<Victory, 'type'> & { type?: 'victory' },
  catalog?: { items: readonly { id: string; name: string }[] },
): string[] {
  const lines: string[] = [];
  if (result.experience > 0) {
    const boss = result.boss_experience ?? 0;
    lines.push(
      boss > 0
        ? `경험치 +${result.experience} (보스 +${boss} 포함)`
        : `경험치 +${result.experience}`,
    );
  }
  if (result.gold > 0) lines.push(`골드 +${result.gold}`);
  if (result.drops.length > 0)
    lines.push(`드롭: ${result.drops.map((id) => itemLabel(catalog, id)).join(', ')}`);
  return lines.length > 0 ? lines : ['얻은 것은 없다'];
}
