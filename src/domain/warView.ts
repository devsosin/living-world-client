import { eventDisplayText } from './ai';
import type { WorldEvent } from './events';
import type { Faction, WarReport } from './world';

/** One `war_report` event: the payload plus the server's template sentence and its order. */
export interface WarPhase extends WarReport {
  seq: number;
  /** The server's template sentence (the envelope `text`). */
  text: string;
}

/** All reports of one border war (same `event_id`), phases oldest first. */
export interface War {
  eventId: string;
  phases: WarPhase[];
  /** Newest phase: what the card headlines. */
  latest: WarPhase;
  ended: boolean;
  /** Region that changed hands because of this war (`territory_changed.cause`), if any. */
  territoryChange?: { regionId: string; from: string; to: string };
}

/**
 * Groups `war_report` events by war, phases ordered by `phase` then `seq` (an out-of-order or
 * repeated delivery never reorders what the player reads). Wars are newest first (latest `seq`).
 * Display only; the numbers are the server's.
 */
export function wars(log: readonly WorldEvent[]): War[] {
  const byWar = new Map<string, WarPhase[]>();
  for (const e of log) {
    if (e.kind !== 'war_report') continue;
    const list = byWar.get(e.payload.event_id) ?? [];
    if (!list.some((p) => p.seq === e.seq))
      list.push({ ...e.payload, seq: e.seq, text: eventDisplayText(e) });
    byWar.set(e.payload.event_id, list);
  }
  const result: War[] = [];
  for (const [eventId, phases] of byWar) {
    phases.sort((a, b) => a.phase - b.phase || a.seq - b.seq);
    const latest = phases[phases.length - 1]!;
    const change = log.find((e) => e.kind === 'territory_changed' && e.payload.cause === eventId);
    result.push({
      eventId,
      phases,
      latest,
      ended: latest.status === 'ended',
      territoryChange:
        change?.kind === 'territory_changed'
          ? { regionId: change.payload.region_id, from: change.payload.from, to: change.payload.to }
          : undefined,
    });
  }
  return result.sort((a, b) => b.latest.seq - a.latest.seq);
}

const WAR_OUTCOME_LABELS: Record<string, string> = {
  defense_held: '방어 성공',
  occupied: '점령',
  truce: '휴전',
};

/** Unknown outcomes are shown as sent. */
export function warOutcomeLabel(outcome: string): string {
  return WAR_OUTCOME_LABELS[outcome] ?? outcome;
}

export function warStatusLabel(status: string): string {
  return status === 'ongoing' ? '교전 중' : status === 'ended' ? '종료' : status;
}

/** Faction display name from the snapshot; falls back to the id. */
export function factionName(factions: readonly Faction[], id: string): string {
  return factions.find((f) => f.id === id)?.name ?? id;
}

/** Bar width 0–100 for a 0..1 or 0..100 value, clamped. */
export function clampPercent(value: number, max: 1 | 100): number {
  return Math.round(Math.min(100, Math.max(0, (value / max) * 100)));
}
