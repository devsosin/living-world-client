import type { ActionDraft } from '@/domain/actions';
import { INVITE_TTL_MS, PARTY_TICK_MS } from './partyActions';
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

  it('a leader invites by name or by character id; the invite holds a place for 60 s', () => {
    const { world, send, advance } = setup();
    send({ action_id: 'party_create' });
    expect(send({ action_id: 'party_invite', target_id: '하린' }).status).toBe(200);
    expect(send({ action_id: 'party_invite', target_id: '202' }).status).toBe(200);
    // The leader's view does not list sent invites; only PARTY_FULL shows them.
    expect(world.snapshot().party).toEqual({
      id: expect.any(Number),
      leader: world.snapshot().character.id,
      members: [expect.objectContaining({ name: '레온' })],
    });
    expect(code(send({ action_id: 'party_invite', target_id: '하린' }))).toBe('INVALID_ACTION');
    expect(code(send({ action_id: 'party_invite', target_id: '없는이' }))).toBe('TARGET_NOT_FOUND');
    send({ action_id: 'party_invite', target_id: '서아' });
    expect(code(send({ action_id: 'party_invite', target_id: '민재' }))).toBe('PARTY_FULL');
    advance(INVITE_TTL_MS + PARTY_TICK_MS);
    expect(send({ action_id: 'party_invite', target_id: '민재' }).status).toBe(200);
  });

  it('inviting without a party creates one; a refused invite leaves none behind', () => {
    const { world, send } = setup();
    expect(code(send({ action_id: 'party_invite', target_id: '없는이' }))).toBe('TARGET_NOT_FOUND');
    expect(world.snapshot().party).toBeUndefined();
    expect(send({ action_id: 'party_invite', target_id: '하린' }).status).toBe(200);
    expect(world.snapshot().party?.members).toHaveLength(1);
    expect(world.snapshot().available_actions).toEqual(
      expect.arrayContaining(['party_invite', 'party_disband']),
    );
  });

  it('shows other members in snapshot.players with exact values', () => {
    const { world, send } = setup();
    send({ action_id: 'party_create' });
    send({ action_id: 'party_invite', target_id: '하린' });
    world.answerPartyInvite('하린', true);
    expect(world.snapshot().players).toEqual([
      expect.objectContaining({ visibility: 'party', name: '하린', online: true, max_hp: 100 }),
    ]);
  });

  it('the leader disbands; a member cannot', () => {
    const { world, send } = setup();
    send({ action_id: 'party_create' });
    send({ action_id: 'party_invite', target_id: '하린' });
    world.answerPartyInvite('하린', true);
    expect(send({ action_id: 'party_disband' }).status).toBe(200);
    expect(world.snapshot().party).toBeUndefined();
    expect(code(send({ action_id: 'party_disband' }))).toBe('INVALID_ACTION');
  });

  it('accepting a received invite joins its party; an expired one answers INVITE_EXPIRED', () => {
    const { world, send } = setup();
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
    // The server's tick then removes it: the id is unknown, so INVALID_ACTION.
    other.advance(PARTY_TICK_MS);
    expect(code(other.send({ action_id: 'party_accept', target_id: late }))).toBe('INVALID_ACTION');
    expect(code(other.send({ action_id: 'party_accept', target_id: '999' }))).toBe(
      'INVALID_ACTION',
    );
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
    expect(world.snapshot().available_actions).not.toContain('party_disband');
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
