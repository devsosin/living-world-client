/**
 * `snapshot.quests[]`: a quest the character holds (server `QuestView`). Goal, title and reward come from the
 * server's template; the client only reads them.
 *
 * A hidden quest (design/35 D-155 B) is an ordinary entry that first shows up once it is unlocked, so
 * nothing marks it: the client never learns an affinity value or a lock condition.
 */
export interface QuestView {
  quest_id: string;
  title: string;
  /** The NPC who gave it. */
  npc_id: string;
  progress: number;
  goal: number;
  /**
   * Part-time job (아르바이트, design/35 §3): repeatable, with a per-day limit. NOT on the server contract yet
   * (the three fields below are mock-only until the server sends them, see the issue linked in the PR).
   */
  repeatable?: boolean;
  /** Jobs the character may take per game day; `done_today` of them are used. */
  daily_limit?: number;
  done_today?: number;
}

export interface QuestGroups {
  /** Ordinary and hidden quests alike. */
  quests: QuestView[];
  partTime: QuestView[];
}

/** Splits the held quests for the list: part-time jobs get their own group. */
export function groupQuests(quests: readonly QuestView[] | undefined): QuestGroups {
  const out: QuestGroups = { quests: [], partTime: [] };
  for (const q of quests ?? []) (q.repeatable ? out.partTime : out.quests).push(q);
  return out;
}

/** "3/5": how far the quest is (a goal of 0 reads as done-or-nothing, never NaN). */
export const questProgressText = (q: Pick<QuestView, 'progress' | 'goal'>): string =>
  `${Math.min(q.progress, q.goal)}/${q.goal}`;

/** "오늘 1/3건" for a part-time job with a daily limit; undefined when the server sent none. */
export function dailyLimitText(
  q: Pick<QuestView, 'daily_limit' | 'done_today'>,
): string | undefined {
  return q.daily_limit === undefined ? undefined : `오늘 ${q.done_today ?? 0}/${q.daily_limit}건`;
}
