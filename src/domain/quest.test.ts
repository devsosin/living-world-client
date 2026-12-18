import { describe, expect, it } from 'vitest';
import { dailyLimitText, groupQuests, questProgressText, type QuestView } from './quest';

const q = (over: Partial<QuestView>): QuestView => ({
  quest_id: 'a',
  title: 'A',
  npc_id: 'n',
  progress: 0,
  goal: 3,
  ...over,
});

describe('quest view', () => {
  it('puts repeatable jobs in their own group and keeps the order', () => {
    const g = groupQuests([
      q({ quest_id: 'x' }),
      q({ quest_id: 'y', repeatable: true }),
      q({ quest_id: 'z' }),
    ]);
    expect(g.quests.map((e) => e.quest_id)).toEqual(['x', 'z']);
    expect(g.partTime.map((e) => e.quest_id)).toEqual(['y']);
    expect(groupQuests(undefined)).toEqual({ quests: [], partTime: [] });
  });

  it('reads progress without overshooting the goal', () => {
    expect(questProgressText(q({ progress: 1 }))).toBe('1/3');
    expect(questProgressText(q({ progress: 9 }))).toBe('3/3');
  });

  it('shows the daily limit only when the server sent one', () => {
    expect(dailyLimitText(q({}))).toBeUndefined();
    expect(dailyLimitText(q({ daily_limit: 3 }))).toBe('오늘 0/3건');
    expect(dailyLimitText(q({ daily_limit: 3, done_today: 2 }))).toBe('오늘 2/3건');
  });
});
