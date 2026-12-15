import type { ActionId } from './actions';
import type { WorldEvent } from './events';
import { formatDuration } from './duration';
import type { Catalog } from './items';
import { itemLabel, skillName } from './labels';
import type { DungeonChoice, DungeonEntrance, DungeonRun, DungeonSummary } from './places';
import type { WorldSnapshot } from './snapshot';

const KIND_LABEL: Record<string, string> = {
  combat: '전투',
  boss: '우두머리',
  trap: '함정',
  rest: '휴식처',
  treasure: '보물',
  unknown: '알 수 없음',
};
const KIND_GLYPH: Record<string, string> = {
  combat: '⚔',
  boss: '☠',
  trap: '⚠',
  rest: '♨',
  treasure: '◆',
  unknown: '?',
};

/** Room kind as a short Korean word; kinds the client does not know read as 알 수 없음. */
export const roomKindLabel = (kind: string): string => KIND_LABEL[kind] ?? KIND_LABEL.unknown!;
export const roomKindGlyph = (kind: string): string => KIND_GLYPH[kind] ?? KIND_GLYPH.unknown!;

/** Game seconds → "게임 1일 4시간" style; under a minute reads as 1분. */
export function formatGameSpan(seconds: number): string {
  const minutes = Math.max(1, Math.round(seconds / 60));
  const days = Math.floor(minutes / 1440);
  const rest = minutes % 1440;
  if (days === 0) return formatDuration(minutes);
  const hours = Math.floor(rest / 60);
  return hours === 0 ? `게임 ${days}일` : `게임 ${days}일 ${hours}시간`;
}

/** Cooldown left until `until` (game seconds), or null when the entrance is open. */
export function cooldownLeft(until: number | undefined, now: number): number | null {
  return until !== undefined && until > now ? until - now : null;
}

export interface EntryView {
  title: string;
  /** Always says the first room is a fight. */
  lines: string[];
  /** Soft warning (the server still decides). */
  levelWarning: string | null;
  cooldown: string | null;
}

/** The confirm shown before `enter_dungeon`. The entrance room is a combat room, so a fight starts at once. */
export function entryView(e: DungeonEntrance, playerLevel: number, now: number): EntryView {
  const left = cooldownLeft(e.cooldown_until_seconds, now);
  return {
    title: `${e.name}에 들어갈까요?`,
    lines: [
      '들어서면 입구 방에서 곧바로 전투가 시작됩니다.',
      '도중에 물러날 수 있지만, 쓰러지면 성문으로 후송되고 경험치를 일부 잃습니다.',
      `권장 레벨 ${e.recommended_level}`,
    ],
    levelWarning:
      playerLevel < e.recommended_level
        ? `권장 레벨(${e.recommended_level})보다 낮습니다. 위험할 수 있습니다.`
        : null,
    cooldown: left === null ? null : `재입장까지 ${formatGameSpan(left)}`,
  };
}

export interface RoomStep {
  id: string;
  state: 'cleared' | 'current';
  kind?: string;
  /** Current room only: the server already lists it in `cleared_rooms` (its fight/trap is done). */
  done?: boolean;
}

export interface DungeonMapView {
  /** Rooms behind the player, oldest first, then the current one. */
  steps: RoomStep[];
  choices: DungeonChoice[];
}

/** Simple room line: the cleared rooms, the current room and what lies ahead (the server sends no full graph). */
export function dungeonMapView(run: DungeonRun): DungeonMapView {
  return {
    // The server puts a resolved current room in `cleared_rooms` too; it is drawn once, as the current step.
    steps: [
      ...run.cleared_rooms
        .filter((id) => id !== run.current_room.id)
        .map((id): RoomStep => ({ id, state: 'cleared' })),
      {
        id: run.current_room.id,
        state: 'current',
        kind: run.current_room.kind,
        done: run.cleared_rooms.includes(run.current_room.id),
      },
    ],
    choices: run.next_choices,
  };
}

/** A retry card ("다시 맞선다") is the current room offered again after a flee or draw. */
export const isRetryChoice = (run: DungeonRun, c: DungeonChoice): boolean =>
  c.room_id === run.current_room.id;

export interface DungeonControls {
  canChoose: boolean;
  canResolveTrap: boolean;
  canRest: boolean;
  /** The rest room is here but its one use is spent. */
  restSpent: boolean;
  canLeave: boolean;
}

/** Every control follows `available_actions`; the client adds none of its own. */
export function dungeonControls(run: DungeonRun, offered: readonly ActionId[]): DungeonControls {
  const has = (a: ActionId) => offered.includes(a);
  return {
    canChoose: has('choose_room'),
    canResolveTrap: run.current_room.kind === 'trap' && has('resolve_trap'),
    canRest: run.current_room.kind === 'rest' && has('use_rest_room'),
    restSpent: run.current_room.kind === 'rest' && run.rest_used,
    canLeave: has('leave_dungeon'),
  };
}

export const dungeonOf = (s: WorldSnapshot): DungeonRun | null =>
  s.dungeon && s.dungeon.status === 'active' ? s.dungeon : null;

const RESULT_TEXT: Record<string, string> = {
  trap_disarmed: '함정을 풀었다.',
  trap_ignored: '함정을 무시하고 지나갔다.',
  rested: '숨을 골랐다.',
  looted: '보물을 챙겼다.',
};

/** Lines of the current run's room log (entered, resolved, loot), oldest first. */
export function runLog(
  events: readonly WorldEvent[],
  catalog?: Catalog,
): { seq: number; text: string }[] {
  let start = -1;
  events.forEach((e, i) => {
    if (e.kind === 'dungeon_entered') start = i;
  });
  const out: { seq: number; text: string }[] = [];
  for (const e of events.slice(start + 1)) {
    if (e.kind === 'dungeon_entered') continue;
    if (e.kind === 'dungeon_room_entered') out.push({ seq: e.seq, text: e.payload.room.text });
    else if (e.kind === 'dungeon_room_resolved')
      out.push({ seq: e.seq, text: e.text || RESULT_TEXT[e.payload.result] || '' });
    else if (e.kind === 'item_gained' && e.payload.source === 'dungeon_room')
      out.push({
        seq: e.seq,
        text: `${itemLabel(catalog, e.payload.item)} ×${e.payload.count} 획득`,
      });
  }
  return out.filter((l) => l.text);
}

export type DungeonOutcome = Extract<WorldEvent, { kind: 'dungeon_cleared' | 'dungeon_failed' }>;

/** Identity of one run end: a world reset that reuses `seq` numbers still differs by kind and dungeon. */
export const outcomeKey = (o: DungeonOutcome): string =>
  `${o.seq}:${o.kind}:${o.payload.dungeon_id}`;

/** The newest clear/fail event not followed by another entry, or null. */
export function lastOutcome(events: readonly WorldEvent[]): DungeonOutcome | null {
  for (let i = events.length - 1; i >= 0; i--) {
    const e = events[i]!;
    if (e.kind === 'dungeon_entered') return null;
    if (e.kind === 'dungeon_cleared' || e.kind === 'dungeon_failed') return e;
  }
  return null;
}

const skillLabel = (catalog: Catalog | undefined, id: string) =>
  catalog?.skills.find((s) => s.id === id)?.name ?? skillName(id);

export interface SummaryView {
  cleared: boolean;
  title: string;
  rows: { label: string; value: string }[];
  items: string[];
  skills: string[];
  /** Cleared only. */
  cooldown: string | null;
}

/**
 * The end-of-run summary. A payload without `summary` (old events) falls back to the reward list.
 * `now` is game seconds (interpolated by the caller) for the cooldown countdown.
 */
export function summaryView(outcome: DungeonOutcome, now: number, catalog?: Catalog): SummaryView {
  const cleared = outcome.kind === 'dungeon_cleared';
  const sum: DungeonSummary | undefined = outcome.payload.summary;
  const items = sum ? sum.items : outcome.kind === 'dungeon_cleared' ? outcome.payload.rewards : [];
  const left = cooldownLeft(sum?.cooldown_until_seconds, now);
  return {
    cleared,
    title: cleared ? '던전 정복' : '던전 실패',
    rows: sum
      ? [
          { label: '통과한 방', value: `${sum.rooms_cleared}개` },
          { label: '경험치', value: `+${sum.exp}` },
          { label: '골드', value: `+${sum.gold}` },
        ]
      : [],
    items: items.map((i) => `${itemLabel(catalog, i.item)} ×${i.count}`),
    skills: (sum?.skill_changes ?? []).map(
      (c) => `${skillLabel(catalog, c.skill)} ${c.from} → ${c.to}`,
    ),
    cooldown: !cleared
      ? null
      : sum?.cooldown_until_seconds === undefined
        ? null
        : left === null
          ? '다시 입장할 수 있습니다.'
          : `재입장까지 ${formatGameSpan(left)}`,
  };
}
