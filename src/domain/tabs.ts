export const MOBILE_TABS = [
  { id: 'game', label: '게임' },
  { id: 'news', label: '소식' },
  { id: 'map', label: '지도' },
  { id: 'bestiary', label: '도감' },
] as const;

export type MobileTabId = (typeof MOBILE_TABS)[number]['id'];
