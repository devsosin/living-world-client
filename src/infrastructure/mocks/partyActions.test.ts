import type { ActionDraft } from '@/domain/actions';
import { INVITE_TTL_MS } from './partyActions';
import { MockWorld } from './mockWorld';

function setup() {
  let t = 1_000_000;
  const world = new MockWorld({ now: () => t });
  let n = 0;
  const send = (draft: ActionDraft) =>
    world.submit({
      ...draft,
      expected_state_version: world.snapshot().state_version,
      idempotency_key: `k${n++}`,
    });
  return { world, send, advance: (ms: number) => (t += ms) };
}

const code = (r: { body: object }) => (r.body as { code?: string }).code;

describe('mock party (design/12 D-186)', () => {
  it('offers only party_create to a character in no party', () => {
    const { world } = setup();
    const s = world.snapshot();
    expect(s.party).toBeUndefined();
    expect(s.available_actions).toContain('party_create');
    expect(s.available_actions).not.toContain('party_invite');
  });

  it('a leader invites by name; the invite holds a place for 60 s and then lapses', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'party_create' });
    expect(send({ action_id: 'party_invite', target_id: '하린' }).status).toBe(200);
    expect(world.snapshot().party?.pending_invites).toHaveLength(1);
    expect(code(send({ action_id: 'party_invite', target_id: '없는이' }))).toBe('TARGET_NOT_FOUND');
    advance(INVITE_TTL_MS);
    expect(world.snapshot().party?.pending_invites).toEqual([]);
  });

  it('invites past the free places are refused (PARTY_FULL)', () => {
    const { world, send } = setup();
    send({ action_id: 'party_create' });
    for (const name of ['하린', '도윤', '서아']) {
      send({ action_id: 'party_invite', target_id: name });
    }
    expect(code(send({ action_id: 'party_invite', target_id: '민재' }))).toBe('PARTY_FULL');
    expect(world.snapshot().available_actions).not.toContain('party_invite');
  });

  it('accepting a received invite joins its party; an expired one answers INVITE_EXPIRED', () => {
    const { world, send, advance } = setup();
    world.receivePartyInvite('하린');
    const id = String(world.snapshot().party_invites![0]!.invite_id);
    expect(send({ action_id: 'party_accept', target_id: id }).status).toBe(200);
    const s = world.snapshot();
    expect(s.party?.members.map((m) => m.name)).toEqual(['하린', '레온']);
    expect(s.party?.leader).not.toBe(s.character.id);
    expect(s.party_invites).toBeUndefined();

    const other = setup();
    other.world.receivePartyInvite('도윤');
    const late = String(other.world.snapshot().party_invites![0]!.invite_id);
    other.advance(INVITE_TTL_MS);
    expect(code(other.send({ action_id: 'party_accept', target_id: late }))).toBe('INVITE_EXPIRED');
    advance(0);
  });

  it('only the leader may remove or hand over; leaving a two-person party disbands it', () => {
    const { world, send } = setup();
    world.receivePartyInvite('하린');
    send({
      action_id: 'party_accept',
      target_id: String(world.snapshot().party_invites![0]!.invite_id),
    });
    const hostId = String(world.snapshot().party!.leader);
    expect(code(send({ action_id: 'party_kick', target_id: hostId }))).toBe('NOT_PARTY_LEADER');
    expect(world.snapshot().available_actions).not.toContain('party_kick');
    send({ action_id: 'party_leave' });
    expect(world.snapshot().party).toBeUndefined();
  });

  it('a member going offline stays in the party, marked offline', () => {
    const { world, send } = setup();
    send({ action_id: 'party_create' });
    send({ action_id: 'party_invite', target_id: '하린' });
    world.answerPartyInvite('하린', true);
    world.setPartyMemberOnline('하린', false);
    expect(world.snapshot().party?.members.map((m) => [m.name, m.online])).toEqual([
      ['레온', true],
      ['하린', false],
    ]);
  });
});
