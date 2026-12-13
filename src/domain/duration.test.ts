import { formatDistanceKm, formatDuration, formatTravelSeconds } from './duration';

describe('formatDistanceKm', () => {
  it('rounds to one decimal', () => {
    expect(formatDistanceKm(8.666666666666671)).toBe('8.7 km');
    expect(formatDistanceKm(17.1)).toBe('17.1 km');
  });
  it('rounds at the boundary and keeps the decimal on whole numbers', () => {
    expect(formatDistanceKm(8.64)).toBe('8.6 km');
    expect(formatDistanceKm(8.65)).toBe('8.7 km');
    expect(formatDistanceKm(6)).toBe('6.0 km');
    expect(formatDistanceKm(0.04)).toBe('0.0 km');
  });
});

describe('formatTravelSeconds', () => {
  it('rounds to whole minutes, at least 1', () => {
    expect(formatTravelSeconds(5400)).toBe('게임 1시간 30분');
    expect(formatTravelSeconds(89)).toBe('게임 1분');
    expect(formatTravelSeconds(0)).toBe('게임 1분');
    expect(formatTravelSeconds(1799.6)).toBe('게임 30분');
  });
});

describe('formatDuration', () => {
  it('splits hours and minutes', () => {
    expect(formatDuration(30)).toBe('게임 30분');
    expect(formatDuration(120)).toBe('게임 2시간');
  });
});
