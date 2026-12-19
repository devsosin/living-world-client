import type { BattleInputResult } from './battleInput';
import { rejected } from './battleInput';
import type { BattleSim } from './MockBattle';

/** The mock server's running battles, looked up by `battle_id` for input requests. */
export class BattleRegistry {
  private readonly battles = new Map<number, BattleSim>();

  add(battle: BattleSim): void {
    this.battles.set(battle.battleId, battle);
  }

  clear(): void {
    this.battles.clear();
  }

  submit(battleId: number, input: Parameters<BattleSim['submit']>[0]): BattleInputResult {
    const battle = this.battles.get(battleId);
    return battle ? battle.submit(input) : rejected('BATTLE_NOT_FOUND', '전투를 찾을 수 없다.', 0);
  }
}
