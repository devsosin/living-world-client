import { eventDisplayText, type EventStaging } from './ai';
import type { WorldEvent } from './events';
import type { Incident, WorldView } from './world';
import { isIncidentActive } from './world';

/** The confirmed event kinds the news panel lists; every other kind (and any unknown one) is ignored. */
const NEWS_KINDS: ReadonlySet<string> = new Set([
  'world_event_started',
  'world_event_updated',
  'world_event_resolved',
  'territory_changed',
  'war_report',
  'chief_action',
]);

export type NewsTone = 'alert' | 'info' | 'good' | 'bad';

export interface NewsLine {
  seq: number;
  /** Short chip: 사건 · 갱신 · 종료 · 영토 · 전황 · 움직임. */
  tag: string;
  /** The staged text when the server sent one, else its own (Korean, template) text. */
  text: string;
  /** Where the text came from (only an AI text is marked in the UI). */
  staging?: EventStaging;
  tone: NewsTone;
  /** Incident this line is about, so a line can be tied to its card. */
  incidentId?: string;
}

/** Show at most this many lines; older ones stay in the server's record. */
export const MAX_NEWS_LINES = 30;

function toLine(e: WorldEvent): NewsLine | null {
  switch (e.kind) {
    case 'world_event_started':
      return {
        seq: e.seq,
        tag: '사건',
        text: eventDisplayText(e),
        staging: e.staging,
        tone: 'alert',
        incidentId: e.payload.event.id,
      };
    case 'world_event_updated':
      return {
        seq: e.seq,
        tag: '갱신',
        text: eventDisplayText(e),
        staging: e.staging,
        tone: 'info',
        incidentId: e.payload.event.id,
      };
    case 'world_event_resolved':
      return {
        seq: e.seq,
        tag: '종료',
        text: eventDisplayText(e),
        staging: e.staging,
        tone: e.payload.outcome === 'success' ? 'good' : 'bad',
        incidentId: e.payload.event.id,
      };
    case 'territory_changed':
      return {
        seq: e.seq,
        tag: '영토',
        text: eventDisplayText(e),
        staging: e.staging,
        tone: 'alert',
        incidentId: e.payload.cause,
      };
    case 'war_report':
      return {
        seq: e.seq,
        tag: '전황',
        text: eventDisplayText(e),
        staging: e.staging,
        tone: 'info',
        incidentId: e.payload.event_id,
      };
    case 'chief_action':
      return {
        seq: e.seq,
        tag: '움직임',
        text: eventDisplayText(e),
        staging: e.staging,
        tone: 'info',
      };
    default:
      return null;
  }
}

/** News lines from the confirmed event log, newest first (by `seq`). Anything else in the log is skipped. */
export function newsLines(log: readonly WorldEvent[]): NewsLine[] {
  return log
    .filter((e) => NEWS_KINDS.has(e.kind))
    .map(toLine)
    .filter((l): l is NewsLine => l !== null)
    .sort((a, b) => b.seq - a.seq)
    .slice(0, MAX_NEWS_LINES);
}

export const INCIDENT_STATE_LABELS: Record<string, string> = {
  proposed: '예고',
  active: '진행 중',
  resolved: '종료',
};

export function incidentStateLabel(state: string): string {
  return INCIDENT_STATE_LABELS[state] ?? state;
}

/** Events to show as cards: active first, then foretold; resolved and unknown states are history only. */
export function openIncidents(world: WorldView | undefined): Incident[] {
  const events = world?.events ?? [];
  return [...events.filter(isIncidentActive), ...events.filter((e) => e.state === 'proposed')];
}

/** Game seconds left to the deadline, or `null` when it has passed. */
export function secondsLeft(incident: Incident, nowGameSeconds: number): number | null {
  const left = incident.deadline_game_seconds - nowGameSeconds;
  return left > 0 ? left : null;
}

/** "3일 4시간" style remainder (game time), coarse on purpose: days+hours, hours+minutes, or minutes. */
export function formatRemaining(seconds: number): string {
  const minutes = Math.max(1, Math.floor(seconds / 60));
  const days = Math.floor(minutes / 1440);
  const hours = Math.floor((minutes % 1440) / 60);
  if (days > 0) return hours > 0 ? `${days}일 ${hours}시간` : `${days}일`;
  const mins = minutes % 60;
  if (hours > 0) return mins > 0 ? `${hours}시간 ${mins}분` : `${hours}시간`;
  return `${mins}분`;
}

/** Progress bar width, clamped to 0–100 so a malformed value cannot break layout. */
export function progressPercent(progress: number): number {
  return Math.round(Math.min(1, Math.max(0, progress)) * 100);
}
