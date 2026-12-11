import { currentGameSeconds, formatImperialTime, type WorldClock } from './clock';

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

  it('formats as imperial calendar time down to seconds', () => {
    expect(formatImperialTime(63_189_600)).toBe('제국력 3년 08시 40분 00초');
    expect(formatImperialTime(0)).toBe('제국력 1년 00시 00분 00초');
    expect(formatImperialTime(31_536_000 + 3_661)).toBe('제국력 2년 01시 01분 01초');
  });
});
