import { formatCompact, formatCount, formatSigned } from './numberFormat';

describe('number formatting', () => {
  it('groups digits', () => {
    expect(formatCount(0)).toBe('0');
    expect(formatCount(2003)).toBe('2,003');
    expect(formatCount(132_634_532)).toBe('132,634,532');
    expect(formatCount(Number.NaN)).toBe('-');
  });

  it('signs deltas', () => {
    expect(formatSigned(10)).toBe('+10');
    expect(formatSigned(-1500)).toBe('-1,500');
    expect(formatSigned(0)).toBe('0');
  });

  it('shortens big numbers to 만 and 억', () => {
    expect(formatCompact(9999)).toBe('9,999');
    expect(formatCompact(12_000)).toBe('1.2만');
    expect(formatCompact(529_100)).toBe('52.91만');
    expect(formatCompact(132_634_532)).toBe('1.33억');
    expect(formatCompact(-250_000_000)).toBe('-2.5억');
  });
});
