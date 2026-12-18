import { dailyLimitText, groupQuests, questProgressText, type QuestView } from '@/domain/quest';
import type { NpcHere } from '@/domain/dialogue';

function QuestRow({ quest, giver }: { quest: QuestView; giver: string | undefined }) {
  const limit = dailyLimitText(quest);
  return (
    <li className="flex flex-col gap-1 rounded border border-neutral-600 bg-neutral-800 p-2">
      <div className="flex items-baseline justify-between gap-2">
        <h4 className="min-w-0 font-semibold break-words">{quest.title}</h4>
        <span className="shrink-0 text-sm text-amber-200 tabular-nums">
          <span className="sr-only">진행 </span>
          {questProgressText(quest)}
        </span>
      </div>
      {(giver || limit) && (
        <p className="text-xs text-neutral-400">{[giver, limit].filter(Boolean).join(' · ')}</p>
      )}
    </li>
  );
}

/**
 * 의뢰: the quests the server lists in `snapshot.quests`, ordinary and hidden alike (a hidden one simply appears
 * once unlocked), and part-time jobs in their own group with the daily limit. Read-only; no affinity or lock value.
 * The giver's name shows only while that NPC stands here (the snapshot has no NPC directory).
 */
export function QuestList({
  quests,
  npcs,
}: {
  quests: readonly QuestView[] | undefined;
  npcs: readonly NpcHere[] | undefined;
}) {
  const { quests: held, partTime } = groupQuests(quests);
  if (held.length === 0 && partTime.length === 0) return null;
  const giver = (q: QuestView) => npcs?.find((n) => n.npc_id === q.npc_id)?.name;
  return (
    <section aria-label="의뢰" className="flex flex-col gap-2">
      <h3 className="text-sm font-semibold">의뢰</h3>
      {held.length > 0 && (
        <ul aria-label="의뢰 목록" className="flex flex-col gap-2">
          {held.map((q) => (
            <QuestRow key={q.quest_id} quest={q} giver={giver(q)} />
          ))}
        </ul>
      )}
      {partTime.length > 0 && (
        <>
          <h3 className="text-sm font-semibold text-neutral-400">아르바이트</h3>
          <ul aria-label="아르바이트 목록" className="flex flex-col gap-2">
            {partTime.map((q) => (
              <QuestRow key={q.quest_id} quest={q} giver={giver(q)} />
            ))}
          </ul>
        </>
      )}
    </section>
  );
}
