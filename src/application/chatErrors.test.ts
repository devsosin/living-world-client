import { ApiError } from './errors';
import { chatNotice } from './chatErrors';

describe('chatNotice', () => {
  it('keeps the server text of a mute (kind, minutes left, reason)', () => {
    const e = new ApiError(403, '음소거 · 12분 남음 · 도배', 'CHAT_MUTED', 1);
    expect(chatNotice(e)).toEqual({ kind: 'muted', text: '음소거 · 12분 남음 · 도배' });
  });

  it('tells a rate limit in its own words and passes invalid-text messages on', () => {
    expect(chatNotice(new ApiError(429, 'x', 'CHAT_RATE_LIMITED', 1)).kind).toBe('rate');
    expect(chatNotice(new ApiError(429, 'x')).kind).toBe('rate');
    expect(chatNotice(new ApiError(422, '파티가 없다', 'CHAT_INVALID', 1))).toEqual({
      kind: 'invalid',
      text: '파티가 없다',
    });
  });

  it('falls back for anything else', () => {
    expect(chatNotice(new Error('boom')).kind).toBe('other');
    expect(chatNotice(new ApiError(500, 'x')).kind).toBe('other');
  });
});
