import { createStore } from 'zustand/vanilla';
import type { MobileTabId, PlayTabId, RefTabId, SheetTabId } from '@/domain/tabs';
import type { MapPoint } from '@/domain/map';
import type { ConnectionStatus, LocationId } from '@/domain/types';
import { loadDismissedOutcome, saveDismissedOutcome } from './dismissedOutcome';

export interface MapLayers {
  territory: boolean;
  incidents: boolean;
  /** Border-war front line and skirmish markers. */
  warFront: boolean;
}

export interface MapPick {
  point: MapPoint;
  location: LocationId | null;
}

/** UI-only state. Server state belongs to TanStack Query / the socket, never here. */
export interface UiState {
  mobileTab: MobileTabId;
  setMobileTab(tab: MobileTabId): void;
  /** Medium desktop: which reference panel the right column shows. */
  refTab: RefTabId;
  setRefTab(tab: RefTabId): void;
  /** Play column: 플레이 로그 or 전술 (beside the log). */
  playTab: PlayTabId;
  setPlayTab(tab: PlayTabId): void;
  /** Character sheet section (상태 · 가방 · 스킬 · 직업). */
  sheetTab: SheetTabId;
  setSheetTab(tab: SheetTabId): void;
  /** Floating action rail expanded. */
  railOpen: boolean;
  setRailOpen(open: boolean): void;
  /** Special action ids the player has seen (opened the panel on); drives the ● badge. UI-only. */
  seenSpecialIds: readonly string[];
  markSpecialSeen(ids: readonly string[]): void;
  /** Nearby `sign` entry ids the player has seen in the 주변 panel; drives the ● on its header. UI-only. */
  /** Key-pouch item ids the player has looked at (열쇠 tab open); drives the ● on the tab. UI-only. */
  seenKeyItems: readonly string[];
  markKeyItemsSeen(ids: readonly string[]): void;
  seenSignIds: readonly string[];
  markSignsSeen(ids: readonly string[]): void;
  /** Place card folded to its title row (phone: keeps the log in view). */
  placeCardFolded: boolean;
  setPlaceCardFolded(folded: boolean): void;
  /** Shop sheet open (the server offers it only at a shop). */
  shopOpen: boolean;
  setShopOpen(open: boolean): void;
  /** Tavern sheet open (the server sends `tavern` only at a settlement with one). */
  tavernOpen: boolean;
  setTavernOpen(open: boolean): void;
  /** Party sheet open. */
  partyOpen: boolean;
  setPartyOpen(open: boolean): void;
  /** Key (`outcomeKey`) of the dungeon clear/fail the player closed; its summary stays hidden, also after a reload. */
  dismissedDungeonOutcome: string;
  dismissDungeonOutcome(key: string): void;
  /** Destination picked on the map and not yet sent (preview). Cleared when sent, closed or the move is cancelled. */
  mapPick: MapPick | null;
  setMapPick(pick: MapPick | null): void;
  /** Trace ids listed when the first data came in (a reload must not flag them as new); null = not read yet. */
  signBaseline: readonly string[] | null;
  setSignBaseline(ids: readonly string[]): void;
  /** Entry picked on a scene (travel view or 주변 tab): the 주변 list highlights it. UI-only. */
  pickedNearbyId: string | null;
  pickNearby(id: string | null): void;
  /** Travel scene folded to its progress line. */
  travelSceneFolded: boolean;
  setTravelSceneFolded(folded: boolean): void;
  /** Key of the exploration hint the player has seen in the 주변 tab (clears its dot). */
  seenHintKey: string;
  setSeenHintKey(key: string): void;
  /** Phone: 세계 소식 summary expanded in the play tab (default folded). */
  newsOpen: boolean;
  setNewsOpen(open: boolean): void;
  /** Incident picked on the map (highlights its news card). UI-only. */
  focusedIncident: string | null;
  focusIncident(id: string | null): void;
  /** War (event id) picked on the map or opened from its news card: the map shows its card. UI-only. */
  focusedWar: string | null;
  focusWar(id: string | null): void;
  /** `seq` of the newest catch-up summary the player closed (cards up to it stay hidden). */
  dismissedCatchUp: number;
  dismissCatchUp(seq: number): void;
  /** `seq` of the newest finished conversation the player closed (its last line stays hidden). UI-only. */
  dismissedDialogueSeq: number;
  /** `seq` of the first snapshot of this page session; talks that ended before it are history. Set once. */
  dialogueSessionSeq: number | null;
  startDialogueSession(seq: number): void;
  dismissDialogue(seq: number): void;
  /** Battle whose replay is open (design/31); null = closed. UI-only: the record itself comes from the server. */
  replayBattleId: number | null;
  openReplay(battleId: number): void;
  closeReplay(): void;
  /** Past battle records list open. */
  recordsOpen: boolean;
  setRecordsOpen(open: boolean): void;
  /** Map layers shown over the terrain. */
  mapLayers: MapLayers;
  setMapLayer(layer: keyof MapLayers, on: boolean): void;
  /** "전투 후 계속 이동": sent with the next move (server default: on). */
  continueAfterBattle: boolean;
  setContinueAfterBattle(on: boolean): void;
  /** WebSocket link state (client-side fact, not game state). */
  connection: ConnectionStatus;
  setConnection(status: ConnectionStatus): void;
}

export const uiStore = createStore<UiState>()((set) => ({
  mobileTab: 'play',
  setMobileTab: (mobileTab) => set({ mobileTab }),
  refTab: 'news',
  setRefTab: (refTab) => set({ refTab }),
  playTab: 'log',
  setPlayTab: (playTab) => set({ playTab }),
  sheetTab: 'status',
  setSheetTab: (sheetTab) => set({ sheetTab }),
  railOpen: false,
  setRailOpen: (railOpen) => set({ railOpen }),
  seenKeyItems: [],
  markKeyItemsSeen: (seenKeyItems) => set({ seenKeyItems }),
  seenSignIds: [],
  markSignsSeen: (seenSignIds) => set({ seenSignIds }),
  seenSpecialIds: [],
  markSpecialSeen: (seenSpecialIds) => set({ seenSpecialIds }),
  placeCardFolded: false,
  setPlaceCardFolded: (placeCardFolded) => set({ placeCardFolded }),
  shopOpen: false,
  setShopOpen: (shopOpen) => set({ shopOpen }),
  tavernOpen: false,
  setTavernOpen: (tavernOpen) => set({ tavernOpen }),
  partyOpen: false,
  setPartyOpen: (partyOpen) => set({ partyOpen }),
  dismissedDungeonOutcome: loadDismissedOutcome(),
  dismissDungeonOutcome: (key) => {
    saveDismissedOutcome(key);
    set({ dismissedDungeonOutcome: key });
  },
  mapPick: null,
  setMapPick: (mapPick) => set({ mapPick }),
  signBaseline: null,
  setSignBaseline: (signBaseline) => set({ signBaseline }),
  pickedNearbyId: null,
  pickNearby: (pickedNearbyId) => set({ pickedNearbyId }),
  travelSceneFolded: false,
  setTravelSceneFolded: (travelSceneFolded) => set({ travelSceneFolded }),
  seenHintKey: '',
  setSeenHintKey: (seenHintKey) => set({ seenHintKey }),
  newsOpen: false,
  setNewsOpen: (newsOpen) => set({ newsOpen }),
  focusedIncident: null,
  focusIncident: (focusedIncident) => set({ focusedIncident }),
  focusedWar: null,
  focusWar: (focusedWar) => set({ focusedWar }),
  dismissedDialogueSeq: 0,
  dialogueSessionSeq: null,
  startDialogueSession: (seq) =>
    set((s) => (s.dialogueSessionSeq === null ? { dialogueSessionSeq: seq } : s)),
  dismissDialogue: (seq) =>
    set((s) => ({ dismissedDialogueSeq: Math.max(s.dismissedDialogueSeq, seq) })),
  dismissedCatchUp: 0,
  dismissCatchUp: (seq) => set((s) => ({ dismissedCatchUp: Math.max(s.dismissedCatchUp, seq) })),
  replayBattleId: null,
  openReplay: (replayBattleId) => set({ replayBattleId, recordsOpen: false }),
  closeReplay: () => set({ replayBattleId: null }),
  recordsOpen: false,
  setRecordsOpen: (recordsOpen) => set({ recordsOpen }),
  mapLayers: { territory: true, incidents: true, warFront: true },
  setMapLayer: (layer, on) => set((s) => ({ mapLayers: { ...s.mapLayers, [layer]: on } })),
  continueAfterBattle: true,
  setContinueAfterBattle: (continueAfterBattle) => set({ continueAfterBattle }),
  connection: 'idle',
  setConnection: (connection) => set({ connection }),
}));
