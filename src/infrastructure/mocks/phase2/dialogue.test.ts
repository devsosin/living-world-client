import type { ActionDraft } from '@/domain/actions';
import { decodeSnapshot } from '@/infrastructure/http/decode';
import { decodeEvent, decodeServerMessage } from '@/infrastructure/realtime/decode';
import { MockWorld } from '../mockWorld';

function setup() {
  const world = new MockWorld();
  let n = 0;
  const act = (draft: ActionDraft) =>
    world.submit({
      ...draft,
      expected_state_version: world.snapshot().state_version,
      idempotency_key: `k-${(n += 1)}`,
    }).body;
  const last = () => world.events.at(-1)!;
  return { world, act, last };
}

describe('mock NPC dialogue (design/15)', () => {
  it('lists the NPC at the gate and offers talk_npc, nothing else of the dialogue', () => {
    const { world } = setup();
    const snap = world.snapshot();
    expect(snap.npcs_here).toEqual([
      { npc_id: 'npc_instructor', name: '교관 한', role: 'instructor', can_talk: true },
    ]);
    expect(snap.available_actions).toContain('talk_npc');
    expect(snap.available_actions).not.toContain('dialogue_choose');
    expect(snap.class_offers).toBeUndefined();
  });

  it('talk → choose → line with choices → end', () => {
    const { world, act, last } = setup();
    expect(act({ action_id: 'talk_npc', target_id: 'npc_instructor' }).status).toBe('accepted');
    const line = last();
    expect(line.kind).toBe('dialogue_line');
    if (line.kind !== 'dialogue_line') return;
    expect(line.payload.line.source).toBe('template');
    expect(line.payload.choices.length).toBeGreaterThan(0);
    const actions = world.snapshot().available_actions;
    expect(actions).toContain('dialogue_choose');
    expect(actions).not.toContain('talk_npc');
    expect(
      act({
        action_id: 'dialogue_choose',
        dialogue_id: line.payload.dialogue_id,
        choice_id: 'ask_class',
      }).status,
    ).toBe('accepted');
    const next = last();
    expect(next.kind).toBe('dialogue_line');
    if (next.kind !== 'dialogue_line') return;
    expect(next.payload.ends).toBe(true);
    expect(next.payload.choices).toEqual([]);
    act({ action_id: 'dialogue_end', dialogue_id: line.payload.dialogue_id });
    expect(last().kind).toBe('dialogue_ended');
    expect(world.snapshot().available_actions).toContain('talk_npc');
  });

  it('rejects an unknown NPC, a wrong dialogue id and a choice the line did not offer', () => {
    const { act } = setup();
    expect(act({ action_id: 'talk_npc', target_id: 'npc_ghost' })).toMatchObject({
      code: 'TARGET_NOT_FOUND',
    });
    act({ action_id: 'talk_npc', target_id: 'npc_instructor' });
    expect(act({ action_id: 'talk_npc', target_id: 'npc_instructor' })).toMatchObject({
      code: 'INVALID_ACTION',
    });
    expect(
      act({ action_id: 'dialogue_choose', dialogue_id: 'dlg_999', choice_id: 'bye' }),
    ).toMatchObject({ code: 'TARGET_NOT_FOUND' });
    expect(
      act({ action_id: 'dialogue_choose', dialogue_id: 'dlg_1', choice_id: 'free_text' }),
    ).toMatchObject({ code: 'INVALID_ACTION' });
  });

  it('the instructor opens a class offer when a class is selectable', () => {
    const { world, act, last } = setup();
    world.discoverSkill('scouting');
    world.trainWeapon('sword');
    world.trainWeapon('sword');
    expect(world.snapshot().character.class_options?.length).toBeGreaterThan(0);
    act({ action_id: 'talk_npc', target_id: 'npc_instructor' });
    act({ action_id: 'dialogue_choose', dialogue_id: 'dlg_1', choice_id: 'ask_class' });
    const offers = world.snapshot().class_offers;
    expect(offers).toHaveLength(1);
    expect(offers![0]).toMatchObject({ source: 'npc', from_npc_id: 'npc_instructor' });
    expect(world.events.some((e) => e.kind === 'class_offer_available')).toBe(true);
    expect(last().kind).toBe('dialogue_line');
  });
});

describe('mock class offers (design/15, D-113)', () => {
  it('has no expiry: it stays across a long wait and only the server withdraws it', () => {
    const { world } = setup();
    const id = world.offerClass('warrior');
    const ev = world.events.at(-1)!;
    expect(ev).toMatchObject({
      kind: 'class_offer_available',
      text: '전직이 가능합니다.',
      payload: {
        offer_id: id,
        class_id: 'warrior',
        source: 'realization',
        source_kind: 'template',
      },
    });
    expect(world.snapshot().class_offers).toHaveLength(1);
    expect(world.snapshot().available_actions).toContain('choose_class');
    expect(world.withdrawClassOffer(id)).toBe(true);
    expect(world.events.at(-1)).toMatchObject({
      kind: 'class_offer_withdrawn',
      payload: { offer_id: id },
    });
    expect(world.snapshot().class_offers).toBeUndefined();
    expect(world.withdrawClassOffer(id)).toBe(false);
  });

  it('choosing the offered class works and withdraws the offers', () => {
    const { world, act } = setup();
    world.offerClass('warrior');
    expect(act({ action_id: 'choose_class', target_id: 'warrior' }).status).toBe('accepted');
    expect(world.snapshot().character.job).toBe('warrior');
    expect(world.snapshot().class_offers).toBeUndefined();
    expect(world.events.at(-1)!.kind).toBe('class_offer_withdrawn');
  });
});

describe('dialogue wire decoding', () => {
  it('every mock event and the snapshot decode', () => {
    const { world, act } = setup();
    world.offerClass('warrior');
    act({ action_id: 'talk_npc', target_id: 'npc_instructor' });
    act({ action_id: 'dialogue_end', dialogue_id: 'dlg_1' });
    world.withdrawClassOffer('offer_1');
    for (const e of world.events) expect(decodeServerMessage(JSON.stringify(e)).type).toBe('event');
    expect(decodeSnapshot(JSON.parse(JSON.stringify(world.snapshot()))).npcs_here).toHaveLength(1);
  });

  it('an old server without the fields: no NPCs, no offers', () => {
    const snap = world0();
    const old: Record<string, unknown> = { ...snap };
    delete old.npcs_here;
    delete old.class_offers;
    const decoded = decodeSnapshot(old);
    expect(decoded.npcs_here).toBeUndefined();
    expect(decoded.class_offers).toBeUndefined();
  });

  it('drops malformed snapshot entries one by one and rejects a non-array field', () => {
    const snap = world0();
    const decoded = decodeSnapshot({
      ...snap,
      npcs_here: [{ npc_id: 'a', name: 'A', role: 'x', can_talk: true }, { npc_id: 'b' }],
      class_offers: [{ offer_id: 'o', class_id: 'c', source: 'npc' }, 7],
    });
    expect(decoded.npcs_here).toHaveLength(1);
    expect(decoded.class_offers).toHaveLength(1);
    expect(() => decodeSnapshot({ ...snap, npcs_here: 'no' })).toThrow();
  });

  it('drops dialogue frames missing what the panel needs', () => {
    const base = { seq: 1, state_version: 2, text: 't' };
    expect(
      decodeEvent({
        ...base,
        kind: 'dialogue_line',
        payload: {
          dialogue_id: 'd',
          npc_id: 'n',
          line: { text: 'hi' },
          choices: [{ choice_id: 'a' }],
        },
      }),
    ).toBeNull();
    expect(decodeEvent({ ...base, kind: 'dialogue_ended', payload: {} })).toBeNull();
    expect(
      decodeEvent({ ...base, kind: 'class_offer_withdrawn', payload: { offer_id: 'o' } }),
    ).not.toBeNull();
  });
});

function world0() {
  return JSON.parse(JSON.stringify(new MockWorld().snapshot())) as ReturnType<
    MockWorld['snapshot']
  >;
}
