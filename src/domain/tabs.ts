/** Mobile bottom tabs (docs/design/11). No news tab in PHASE 0: news is desktop-only for now. */
export const MOBILE_TABS = [
  { id: 'play', label: '플레이' },
  { id: 'character', label: '캐릭터' },
  { id: 'map', label: '지도' },
  { id: 'army', label: '부대' },
  { id: 'bestiary', label: '도감' },
] as const;

export type MobileTabId = (typeof MOBILE_TABS)[number]['id'];

/** Tabs that live in the left (game) column on desktop. */
export const GAME_TABS: readonly MobileTabId[] = ['play', 'character', 'army'];

export function isGameTab(tab: MobileTabId): boolean {
  return GAME_TABS.includes(tab);
}
