/** Mobile bottom tabs (docs/design/11). No news tab in PHASE 0: news is desktop-only for now. */
export const MOBILE_TABS = [
  { id: 'play', label: '플레이' },
  { id: 'character', label: '캐릭터' },
  { id: 'map', label: '지도' },
  { id: 'surroundings', label: '주변' },
  { id: 'chat', label: '채팅' },
  { id: 'army', label: '부대' },
  { id: 'bestiary', label: '도감' },
] as const;

export type MobileTabId = (typeof MOBILE_TABS)[number]['id'];

/** Tabs that live in the left (game) column on desktop. */
export const GAME_TABS: readonly MobileTabId[] = ['play', 'character', 'army'];

export function isGameTab(tab: MobileTabId): boolean {
  return GAME_TABS.includes(tab);
}

/**
 * The tab to mark as selected. A battle replaces every game-column tab (play, character, army)
 * with the battle screen, so those all read as the play tab while it lasts; map and bestiary
 * still show their own content.
 */
export function shownTab(selected: MobileTabId, inBattle: boolean): MobileTabId {
  return inBattle && isGameTab(selected) ? 'play' : selected;
}

/**
 * Reference tabs (세계 소식 / 지도 / 주변 / 도감): the right column on medium desktop widths
 * (`lg` up to `wide`), where one panel at a time gets the whole column height.
 */
export const REF_TABS = [
  { id: 'news', label: '세계 소식' },
  { id: 'chat', label: '채팅' },
  { id: 'map', label: '지도' },
  { id: 'surroundings', label: '주변' },
  { id: 'bestiary', label: '도감' },
] as const;

export type RefTabId = (typeof REF_TABS)[number]['id'];

/** Sections of the character sheet (phone: inside the 캐릭터 tab; desktop: left character panel). */
export const SHEET_TABS = [
  { id: 'status', label: '상태' },
  { id: 'stats', label: '능력' },
  { id: 'bag', label: '가방' },
  { id: 'skills', label: '스킬' },
  { id: 'class', label: '직업' },
] as const;

export type SheetTabId = (typeof SHEET_TABS)[number]['id'];

/** Tabs of the play column next to the log (desktop only; on a phone 부대/전술 is the 부대 bottom tab). */
export const PLAY_TABS = [
  { id: 'log', label: '플레이 로그' },
  { id: 'army', label: '부대/전술' },
] as const;

export type PlayTabId = (typeof PLAY_TABS)[number]['id'];
