import { decodeServerMessage } from '@/infrastructure/realtime/decode';
import {
  decodeBlocked,
  decodeChatHistory,
  decodeChatMessage,
  decodeChatMutes,
  decodeChatReports,
  decodeChatSent,
} from './decodeChat';

const player = {
  id: 7,
  channel: 'region',
  sender: { character_id: 11, name: '미라' },
  text: '안녕',
  sent_at_ms: 1_000,
};
const server = { id: 8, channel: 'world_news', sender: null, text: '소식', sent_at_ms: 2_000 };

describe('chat contract (server PR #543)', () => {
  it('decodes player and server lines; a malformed line is null', () => {
    expect(decodeChatMessage(player)).toEqual(player);
    expect(decodeChatMessage(server)?.sender).toBeNull();
    expect(decodeChatMessage({ ...player, channel: 'shout' })).toBeNull();
    expect(decodeChatMessage({ ...player, sender: { name: 'x' } })).toBeNull();
    expect(decodeChatMessage({ ...player, text: 5 })).toBeNull();
  });

  it('decodes the HTTP bodies', () => {
    expect(decodeChatSent({ message: player })).toEqual(player);
    expect(decodeChatHistory({ channel: 'region', messages: [player] }).messages).toHaveLength(1);
    expect(decodeBlocked({ blocked: [1, 2] })).toEqual([1, 2]);
    expect(() => decodeChatHistory({ channel: 'region', messages: [{}] })).toThrow();
    expect(() => decodeBlocked({ blocked: ['a'] })).toThrow();
  });

  it('decodes the operator lists', () => {
    const report = {
      id: 1,
      at_ms: 5,
      reporter: { character_id: 12, account_id: 'acct-1' },
      target_character_id: 11,
      channel: 'region',
      message: { id: 7, text: '안녕', sent_at_ms: 1_000 },
      reason: '광고',
    };
    expect(decodeChatReports({ reports: [report] })[0]?.reporter.account_id).toBe('acct-1');
    const mute = {
      character_id: 11,
      kind: 'suspend',
      reason: '욕설',
      since_ms: 1,
      until_ms: null,
      active: true,
    };
    expect(decodeChatMutes({ mutes: [mute] })[0]?.until_ms).toBeNull();
    expect(() => decodeChatMutes({ mutes: [{ ...mute, kind: 'ban' }] })).toThrow();
  });

  it('classifies the socket frame as chat, never as an event', () => {
    const frame = JSON.stringify({ kind: 'chat_message', payload: player });
    expect(decodeServerMessage(frame)).toEqual({ type: 'chat', message: player });
    const bad = JSON.stringify({ kind: 'chat_message', payload: { id: 1 } });
    expect(decodeServerMessage(bad).type).toBe('ignored');
  });
});
