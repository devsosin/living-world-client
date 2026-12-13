import { currentGameSeconds, formatImperialTime, timeOfDay, type WorldClock } from './clock';

const clock: WorldClock = {
  game_time_seconds: 63_189_600,
  time_scale: 6,
  server_time_ms: 1_000_000,
};

describe('game clock', () => {
  it('advances by elapsed real time times the scale', () => {
    expect(currentGameSeconds(clock, 1_000_000)).toBe(63_189_600);
    expect(currentGameSeconds(clock, 1_010_000)).toBe(63_189_660);
  });

  it('never runs backwards when the local clock is behind the server', () => {
    expect(currentGameSeconds(clock, 900_000)).toBe(63_189_600);
  });

  it('formats as imperial calendar time with day of year and seconds', () => {
    expect(formatImperialTime(63_189_600)).toBe('제국력 3년 12일차 08시 40분 00초');
    expect(formatImperialTime(0)).toBe('제국력 1년 1일차 00시 00분 00초');
    expect(formatImperialTime(3_661)).toBe('제국력 1년 1일차 01시 01분 01초');
  });

  it('uses a 360-day year (12 x 30), day of year 1-360', () => {
    const year = 360 * 86_400;
    expect(formatImperialTime(year - 1)).toBe('제국력 1년 360일차 23시 59분 59초');
    expect(formatImperialTime(year)).toBe('제국력 2년 1일차 00시 00분 00초');
  });
});

describe('timeOfDay', () => {
  const at = (h: number) => timeOfDay(h * 3600 + 5 * 86_400);
  it('maps hours to bands', () => {
    expect([3, 4, 6, 10, 11, 16, 17, 19, 20, 23, 0].map(at)).toEqual([
      '밤',
      '새벽',
      '아침',
      '아침',
      '낮',
      '낮',
      '저녁',
      '저녁',
      '밤',
      '밤',
      '밤',
    ]);
  });
});
