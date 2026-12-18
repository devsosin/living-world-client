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

describe('mock joint move (D-187)', () => {
  const KEEP = { x: 40, y: 40 };

  function withParty() {
    const t = setup();
    t.send({ action_id: 'party_create' });
    for (const name of ['하린', '도윤']) {
      t.send({ action_id: 'party_invite', target_id: name });
      t.world.answerPartyInvite(name, true);
    }
    return t;
  }
  const propose = (t: ReturnType<typeof setup>) =>
    t.send({ action_id: 'party_propose_move', target: KEEP });

  it('only the leader proposes; the check lasts 30 s and offers 준비 to members', () => {
    const t = withParty();
    expect(t.world.snapshot().available_actions).toContain('party_propose_move');
    expect(propose(t).status).toBe(200);
    const s = t.world.snapshot();
    const move = s.party!.move!;
    expect(move.state).toBe('ready_check');
    expect(move.deadline_ms! - 1_000_000).toBe(30_000);
    // The slowest online member sets the pace (도윤 3.2 km/h).
    expect(move.speed_kmh).toBe(3.2);
    expect(s.party!.members.map((m) => m.ready)).toEqual([true, false, false]);
    expect(s.available_actions).toContain('party_ready');
    expect(s.available_actions).not.toContain('party_propose_move');
    expect(code(propose(t))).toBe('INVALID_ACTION');
  });

  it('everyone ready leaves at once and the party moves once', () => {
    const t = withParty();
    propose(t);
    t.world.answerPartyMove('하린', true);
    expect(t.world.snapshot().party!.move!.state).toBe('ready_check');
    t.world.answerPartyMove('도윤', true);
    const s = t.world.snapshot();
    expect(s.party!.move).toMatchObject({ state: 'departed', speed_kmh: 3.2 });
    expect(s.party!.move!.participants).toHaveLength(3);
    expect(s.movement).not.toBeNull();
    expect(s.available_actions).toContain('party_split');
  });

  it('at the deadline only the ready go; the others stay in the party', () => {
    const t = withParty();
    propose(t);
    t.world.answerPartyMove('하린', true);
    t.advance(30_000);
    const s = t.world.snapshot();
    expect(s.party!.move).toMatchObject({ state: 'departed', slowest: 1, speed_kmh: 4 });
    expect(s.party!.members.map((m) => m.name)).toEqual(['레온', '하린', '도윤']);
    expect(s.party!.move!.participants).toEqual([1, 201]);
  });

  it('따로 가기 stops this character in place', () => {
    const t = withParty();
    propose(t);
    t.world.answerPartyMove('하린', true);
    t.world.answerPartyMove('도윤', true);
    const id = t.world.snapshot().party!.move!.move_id;
    expect(t.send({ action_id: 'party_split', target_id: id }).status).toBe(200);
    const s = t.world.snapshot();
    expect(s.movement).toBeNull();
    expect(s.party!.move ?? null).toBeNull();
    expect(s.party!.members).toHaveLength(3);
  });

  it('an offline member is not asked and cannot hold the party back', () => {
    const t = withParty();
    t.world.setPartyMemberOnline('도윤', false);
    propose(t);
    t.world.answerPartyMove('하린', true);
    expect(t.world.snapshot().party!.move).toMatchObject({ state: 'departed', speed_kmh: 4 });
  });

  it('a proposal without a reachable destination is refused like a move', () => {
    const t = withParty();
    expect(t.send({ action_id: 'party_propose_move' }).status).toBeGreaterThanOrEqual(400);
    expect(t.world.snapshot().party!.move ?? null).toBeNull();
  });
});
