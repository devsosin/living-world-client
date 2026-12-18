import { confirm, type WorldState } from './worldState';

const UP = [
  '',
  '부대가 지시에 따르기 시작했다.',
  '부대의 손발이 맞아 간다.',
  '부대가 당신을 믿고 따른다.',
  '부대가 한 몸처럼 움직인다.',
];
const DOWN = [
  '부대가 당신의 지휘를 미심쩍어 한다.',
  '부대의 손발이 다시 어긋나기 시작했다.',
  '부대가 당신을 덜 믿는 눈치다.',
  '부대의 움직임이 한결 흐트러졌다.',
];

/**
 * Dev/test: sets the 통솔 tier. A different tier (up or down) is a `leadership_tier_changed`;
 * the first value only makes the snapshot field appear. Wording is a mock stand-in (가칭).
 */
export function setLeadershipTier(state: WorldState, tier: number): void {
  const previous = state.leadershipTier;
  state.leadershipTier = tier;
  if (previous === undefined || previous === tier) {
    state.version += 1;
    return;
  }
  const text = tier > previous ? UP[tier]! : DOWN[tier]!;
  confirm(state, { kind: 'leadership_tier_changed', payload: { tier, previous } }, text);
}
