import { keyItemRows, unseenKeyItems, UNKNOWN_QUEST } from './keyPouch';
import type { Catalog } from './items';
import type { QuestView } from './quest';

const catalog = {
  items: [
    { id: 'pass', name: '통행패', kind: 'quest', value: 0, expires_with: 'errand' },
    { id: 'orphan', name: '낡은 쪽지', kind: 'quest', value: 0, expires_with: 'gone' },
  ],
  skills: [],
} as Catalog;
const quests = [{ quest_id: 'errand', title: '심부름' }] as QuestView[];

describe('key pouch view', () => {
  it('names the quest each item belongs to, keeps server order, and tolerates a missing quest', () => {
    const rows = keyItemRows(
      {
        key_items: [
          { item: 'orphan', count: 1 },
          { item: 'pass', count: 2 },
        ],
      },
      catalog,
      quests,
    );
    expect(rows.map((r) => [r.item, r.count, r.quest])).toEqual([
      ['orphan', 1, UNKNOWN_QUEST],
      ['pass', 2, '심부름'],
    ]);
  });

  it('treats an old snapshot without key_items as an empty pouch', () => {
    expect(keyItemRows({}, catalog, undefined)).toEqual([]);
    expect(unseenKeyItems({}, [])).toEqual([]);
  });

  it('reports only the ids not looked at yet', () => {
    const c = {
      key_items: [
        { item: 'pass', count: 1 },
        { item: 'orphan', count: 1 },
      ],
    };
    expect(unseenKeyItems(c, ['pass'])).toEqual(['orphan']);
  });
});
