import type { ChatMessage } from './chat';
import { appendChat, sameRun, sendable, unreadLabel } from './chatView';

const line = (id: number, who = 11, at = id * 1000): ChatMessage => ({
  id,
  channel: 'region',
  sender: { character_id: who, name: `p${who}` },
  text: `t${id}`,
  sent_at_ms: at,
});

describe('appendChat', () => {
  it('appends in order and keeps only the newest lines', () => {
    const list = [line(1), line(2), line(3)];
    expect(appendChat(list, line(4), 3).map((m) => m.id)).toEqual([2, 3, 4]);
  });

  it('hands back the same array for a line it already has', () => {
    const list = [line(1), line(2)];
    expect(appendChat(list, line(2))).toBe(list);
  });
});

describe('sameRun', () => {
  it('groups the same sender within a minute only', () => {
    expect(sameRun(line(1, 11, 0), line(2, 11, 30_000))).toBe(true);
    expect(sameRun(line(1, 11, 0), line(2, 11, 61_000))).toBe(false);
    expect(sameRun(line(1, 11, 0), line(2, 12, 1_000))).toBe(false);
    expect(sameRun(undefined, line(1))).toBe(false);
    expect(sameRun({ ...line(1), sender: null }, { ...line(2), sender: null })).toBe(false);
  });
});

describe('sendable / unreadLabel', () => {
  it('needs 1..200 characters after trimming (counted as characters, not UTF-16 units)', () => {
    expect(sendable('   ')).toBe(false);
    expect(sendable(' 안녕 ')).toBe(true);
    expect(sendable('가'.repeat(200))).toBe(true);
    expect(sendable('가'.repeat(201))).toBe(false);
    expect(sendable('😀'.repeat(200))).toBe(true);
  });

  it('caps the badge at 99+', () => {
    expect([0, 1, 99, 100].map(unreadLabel)).toEqual(['', '1', '99', '99+']);
  });
});
