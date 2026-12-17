import { baseStatLabel } from './labels';
import {
  passiveLabel,
  passiveProgressText,
  passiveRatio,
  trainingBlock,
  trainingCapText,
  trainingPercent,
  trainingRatio,
} from './trainingView';
import type { TrainingEntry } from './stats';

const t = (over: Partial<TrainingEntry> = {}): TrainingEntry => ({
  stat: 'str',
  progress: 40,
  next_at: 100,
  gained: 0,
  cap: 3,
  daily_left: 1,
  ...over,
});

describe('training view rules', () => {
  it('turns progress into a ratio and never shows 100% early', () => {
    expect(trainingRatio(t())).toBe(0.4);
    expect(trainingPercent(t({ progress: 100 }))).toBe(99);
    expect(trainingRatio(t({ next_at: 0 }))).toBe(0);
  });

  it('states the level and daily caps plainly', () => {
    expect(trainingCapText(t({ gained: 2 }))).toBe('수련 +2 / 상한 3 · 오늘 남은 횟수 1');
    expect(trainingBlock(t())).toBeNull();
    expect(trainingBlock(t({ gained: 3 }))).toContain('상한에 닿았다');
    expect(trainingBlock(t({ daily_left: 0 }))).toContain('오늘');
    expect(trainingBlock(t({ gained: 3 }))).toContain(baseStatLabel('str'));
  });

  it('describes passives', () => {
    expect(passiveLabel({ id: 'walking' })).toBe('걷기');
    expect(passiveLabel({ id: 'zzz' })).toBe('활동');
    const p = { id: 'walking', level: 2, progress: 640, next_at: 1800 };
    expect(passiveProgressText(p)).toBe('640 / 1,800');
    expect(passiveRatio(p)).toBeCloseTo(0.355, 2);
    expect(passiveProgressText({ id: 'weapon_sword', level: 5, progress: 150 })).toBe(
      '최고 단계 · 150',
    );
    expect(passiveRatio({ id: 'weapon_sword', level: 5, progress: 150 })).toBe(1);
  });
});
