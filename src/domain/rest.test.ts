import { maxVitals } from './character';
import { eventTag } from './eventLog';
import type { WorldEvent } from './events';
import {
  minutesLeft,
  pausedDestinationLabel,
  pauseReasonText,
  restedValue,
  restText,
  shownVitals,
} from './rest';
import type { GameMap } from './map';

const rest = { place: 'settlement', started_at_seconds: 20000, full_at_seconds: 21200 };

describe('restText', () => {
  it('names the place and the minutes until full (rounded up)', () => {
    expect(restText(rest, 20000)).toBe('휴식 중 (거점) · 가득 참까지 20분');
    expect(restText(rest, 20001)).toBe('휴식 중 (거점) · 가득 참까지 20분');
    expect(restText({ ...rest, place: 'field' }, 20600)).toBe('휴식 중 (야외) · 가득 참까지 10분');
  });

  it('says it is about to be full instead of 0분, and tolerates an unknown place', () => {
    expect(restText(rest, 21200)).toBe('휴식 중 (거점) · 곧 가득 참');
    expect(restText({ ...rest, place: 'inn' }, 21200)).toContain('(inn)');
    expect(minutesLeft(100, 500)).toBe(0);
  });
});

describe('restedValue / shownVitals', () => {
  it('rises in a straight line from the snapshot value to the maximum at full_at_seconds', () => {
    expect(restedValue(40, 100, 20000, 21200, 20000)).toBe(40);
    expect(restedValue(40, 100, 20000, 21200, 20600)).toBe(70);
    expect(restedValue(40, 100, 20000, 21200, 21200)).toBe(100);
    expect(restedValue(40, 100, 20000, 21200, 99999)).toBe(100);
  });

  it('never moves backwards in time, never shows more than the max, keeps a full bar', () => {
    expect(restedValue(40, 100, 20000, 21200, 100)).toBe(40);
    expect(restedValue(100, 100, 20000, 21200, 20600)).toBe(100);
    expect(restedValue(40, 100, 20000, 20000, 20000)).toBe(100);
  });

  it('is the snapshot value itself when not resting', () => {
    const c = { hp: 12, mp: 5, stats: { max_hp: 70, max_mp: 22 } } as never;
    expect(shownVitals(c, null, 20000, 30000)).toEqual({ hp: 12, mp: 5 });
    expect(shownVitals(c, rest, 20000, 20600)).toEqual({ hp: 41, mp: 13 });
  });

  it('fills up to the effective max (gear and passives), not the base stats (#312)', () => {
    const c = {
      hp: 40,
      mp: 5,
      stats: { max_hp: 100, max_mp: 20 },
      effective_stats: { max_hp: 140, max_mp: 30 },
    } as never;
    expect(maxVitals(c)).toEqual({ max_hp: 140, max_mp: 30 });
    expect(maxVitals({ stats: { max_hp: 100, max_mp: 20 } } as never)).toEqual({
      max_hp: 100,
      max_mp: 20,
    });
    expect(shownVitals(c, rest, 20000, 21200)).toEqual({ hp: 140, mp: 30 });
  });
});

describe('paused move texts', () => {
  const map = { locations: [{ id: 'north_forest', name: '북쪽 숲' }] } as unknown as GameMap;

  it('has a line per reason and a fallback for a new one', () => {
    for (const r of ['defeat', 'fled', 'draw', 'low_hp']) {
      expect(pauseReasonText(r)).not.toBe(pauseReasonText('unheard_of'));
    }
    expect(pauseReasonText('unheard_of')).toBe('이동이 멈췄다.');
  });

  it('names the destination, or the point when there is none', () => {
    const target = { x: 30.4, y: 60 };
    expect(
      pausedDestinationLabel(
        { reason: 'fled', destination: 'north_forest', target, mode: 'walk' },
        map,
      ),
    ).toBe('북쪽 숲');
    expect(pausedDestinationLabel({ reason: 'fled', target, mode: 'walk' }, map)).toBe('(30, 60)');
  });
});

describe('eventTag', () => {
  it('labels a resumed move_started "이동을 이어 간다"', () => {
    const base = { seq: 1, state_version: 1, text: 't' };
    const started = (resumed?: boolean) =>
      ({ ...base, kind: 'move_started', payload: { resumed } }) as unknown as WorldEvent;
    expect(eventTag(started(true))).toBe('이동을 이어 간다');
    expect(eventTag(started())).toBe('이동');
  });
});
