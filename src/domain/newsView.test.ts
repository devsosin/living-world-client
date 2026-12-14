import { describe, expect, it } from 'vitest';
import type { WorldEvent } from './events';
import {
  formatRemaining,
  incidentStateLabel,
  newsLines,
  openIncidents,
  progressPercent,
  secondsLeft,
} from './newsView';
import type { Incident, WorldView } from './world';

const incident = (over: Partial<Incident> = {}): Incident => ({
  id: 'evt_1',
  template: 't',
  state: 'active',
  region_id: 'r',
  factions: [],
  title: '오크 식량난',
  deadline_game_seconds: 10_000,
  progress: 0.25,
  my_contribution: null,
  ...over,
});

const ev = (seq: number, body: object, text = `t${seq}`): WorldEvent =>
  ({ seq, state_version: seq, text, ...body }) as WorldEvent;

describe('newsLines', () => {
  it('keeps only news kinds, newest first', () => {
    const log = [
      ev(1, { kind: 'world_event_started', payload: { event: incident() } }),
      ev(2, { kind: 'move_started', payload: {} }),
      ev(3, { kind: 'war_report', payload: { event_id: 'evt_3' } }),
      ev(4, {
        kind: 'territory_changed',
        payload: { region_id: 'r', from: 'a', to: 'b', cause: 'evt_3' },
      }),
      ev(5, { kind: 'something_new', payload: {} }),
      ev(6, { kind: 'world_event_resolved', payload: { event: incident(), outcome: 'expired' } }),
    ];
    const lines = newsLines(log);
    expect(lines.map((l) => l.seq)).toEqual([6, 4, 3, 1]);
    expect(lines.map((l) => l.tag)).toEqual(['종료', '영토', '전황', '사건']);
    expect(lines[0]).toMatchObject({ tone: 'bad', incidentId: 'evt_1' });
    expect(lines[1]?.incidentId).toBe('evt_3');
  });

  it('marks a successful resolution good and uses the server text', () => {
    const [line] = newsLines([
      ev(
        1,
        { kind: 'world_event_resolved', payload: { event: incident(), outcome: 'success' } },
        '해소되었다.',
      ),
    ]);
    expect(line).toMatchObject({ tone: 'good', text: '해소되었다.' });
  });

  it('caps the list', () => {
    const log = Array.from({ length: 50 }, (_, i) =>
      ev(i + 1, { kind: 'war_report', payload: { event_id: 'e' } }),
    );
    const lines = newsLines(log);
    expect(lines).toHaveLength(30);
    expect(lines[0]?.seq).toBe(50);
  });
});

describe('openIncidents', () => {
  it('lists active before proposed and skips resolved or unknown states', () => {
    const world: WorldView = {
      factions: [],
      territories: [],
      events: [
        incident({ id: 'a', state: 'proposed' }),
        incident({ id: 'b', state: 'resolved' }),
        incident({ id: 'c', state: 'active' }),
        incident({ id: 'd', state: 'novel' }),
      ],
    };
    expect(openIncidents(world).map((e) => e.id)).toEqual(['c', 'a']);
    expect(openIncidents(undefined)).toEqual([]);
  });
});

describe('helpers', () => {
  it('labels states and falls back to the raw value', () => {
    expect(incidentStateLabel('active')).toBe('진행 중');
    expect(incidentStateLabel('novel')).toBe('novel');
  });
  it('computes and formats the remaining time', () => {
    expect(secondsLeft(incident(), 4_000)).toBe(6_000);
    expect(secondsLeft(incident(), 10_000)).toBeNull();
    expect(formatRemaining(90_000)).toBe('1일 1시간');
    expect(formatRemaining(86_400)).toBe('1일');
    expect(formatRemaining(5_400)).toBe('1시간 30분');
    expect(formatRemaining(10)).toBe('1분');
  });
  it('clamps progress', () => {
    expect(progressPercent(0.256)).toBe(26);
    expect(progressPercent(2)).toBe(100);
    expect(progressPercent(-1)).toBe(0);
  });
});
