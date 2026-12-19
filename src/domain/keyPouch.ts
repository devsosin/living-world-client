import type { Character } from './character';
import { itemById } from './bagView';
import type { Catalog, ItemDef } from './items';
import type { QuestView } from './quest';

/** Why a key item has no sell/discard button (D-208): shown in place of the actions. */
export const KEY_ITEM_LOCKED_REASON =
  '의뢰 아이템이라 팔거나 버릴 수 없다. 의뢰가 끝나면 사라진다.';

/** Shown when the linked quest is not in `snapshot.quests` (already handed in, or not listed). */
export const UNKNOWN_QUEST = '연결된 의뢰';

export interface KeyItemRow {
  item: string;
  count: number;
  def: ItemDef | undefined;
  /** Title of the quest the item belongs to (the server's `expires_with` matched to `quests[]`). */
  quest: string;
}

/** Key pouch entries in the server's order, with the quest each one belongs to. No slots, no capacity. */
export function keyItemRows(
  character: Pick<Character, 'key_items'>,
  catalog: Catalog | undefined,
  quests: readonly QuestView[] | undefined,
): KeyItemRow[] {
  return (character.key_items ?? []).map(({ item, count }) => {
    const def = itemById(catalog, item);
    const quest = quests?.find((q) => q.quest_id === def?.expires_with)?.title;
    return { item, count, def, quest: quest ?? UNKNOWN_QUEST };
  });
}

/** Ids in the pouch the player has not looked at yet (the ● on the 열쇠 tab). */
export const unseenKeyItems = (
  character: Pick<Character, 'key_items'>,
  seen: readonly string[],
): string[] => (character.key_items ?? []).map((k) => k.item).filter((id) => !seen.includes(id));
