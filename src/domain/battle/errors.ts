/** Battle-input error codes and their fixed HTTP status (server PR #24/#25). */
export const BATTLE_ERROR_STATUS = {
  BATTLE_NOT_FOUND: 404,
  OUT_OF_RANGE: 422,
  ON_COOLDOWN: 422,
  NOT_ENOUGH_MP: 422,
  NOT_PLAYER_UNIT: 422,
  /** A weapon technique without its weapon family equipped (also a disabled candidate's `reason`). */
  SKILL_WEAPON_REQUIRED: 422,
  BATTLE_ENDED: 409,
} as const;
export type BattleErrorCode = keyof typeof BATTLE_ERROR_STATUS;
