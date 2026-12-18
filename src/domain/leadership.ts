/**
 * 통솔 (design/34 H-2, D-162): the army's leadership shown only as a coarse 5-step phrase.
 * The server sends `army.leadership_tier` (0..4) and `leadership_tier_changed`; the value itself
 * never reaches the client, and the tier is shown as received (the server debounces the border).
 * The wording is provisional (가칭) until the owner fixes it.
 */
export const LEADERSHIP_PHRASES: readonly string[] = [
  '부대가 아직 당신의 지휘에 서툴다',
  '지시에 따르기 시작했다',
  '손발이 맞아 간다',
  '믿고 따른다',
  '한 몸처럼 움직인다',
];

/** The phrase of a tier, or `null` when the field is absent or not a whole number 0..4 (then nothing is drawn). */
export function leadershipPhrase(tier: number | undefined): string | null {
  if (tier === undefined || !Number.isInteger(tier)) return null;
  return LEADERSHIP_PHRASES[tier] ?? null;
}
