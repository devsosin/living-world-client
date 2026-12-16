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
  const kinds = () => world.events.map((e) => e.kind);
  return { world, act, last, kinds };
}

const talk = (act: ReturnType<typeof setup>['act'], npc = 'class_instructor') =>
  act({ action_id: 'talk_npc', target_id: npc });
const choose = (act: ReturnType<typeof setup>['act'], id: string, choice: string) =>
  act({ action_id: 'dialogue_choose', target_id: id, choice_id: choice });

describe('mock NPC dialogue (server contract, design/15)', () => {
  it('lists the gate NPCs with the server role names and offers talk_npc only', () => {
    const { world } = setup();
    const snap = world.snapshot();
    expect(snap.npcs_here?.map((n) => [n.npc_id, n.role])).toEqual([
      ['class_instructor', 'class_instructor'],
      ['gate_captain', 'watch'],
    ]);
    expect(snap.available_actions).toContain('talk_npc');
    expect(snap.available_actions).not.toContain('dialogue_choose');
    expect(snap.class_offers).toBeUndefined();
  });

  it('talk → choose → leaf ends with completed; dialogue events never bump state_version', () => {
    const { world, act, last, kinds } = setup();
    const v0 = world.snapshot().state_version;
    expect(talk(act).status).toBe('accepted');
    const line = last();
    if (line.kind !== 'dialogue_line') throw new Error('line expected');
    expect(line.payload.dialogue_id).toBe('dlg_1');
    expect(line.payload.line.source).toBe('template');
    expect(line.text).toBe('교관 하이델: 모험가인가. 무엇이 궁금한가?');
    expect(world.snapshot().available_actions).toEqual(
      expect.arrayContaining(['dialogue_choose', 'dialogue_end']),
    );
    expect(choose(act, 'dlg_1', 'about_classes').status).toBe('accepted');
    expect(choose(act, 'dlg_1', 'bye').status).toBe('accepted');
    expect(last()).toMatchObject({ kind: 'dialogue_ended', payload: { outcome: 'completed' } });
    expect(kinds()).toEqual(['dialogue_line', 'dialogue_line', 'dialogue_ended']);
    expect(world.snapshot().state_version).toBe(v0);
    expect(world.snapshot().available_actions).not.toContain('dialogue_choose');
  });

  it('a line without choices has ends: true and is followed by dialogue_ended', () => {
    const { world, act, kinds } = setup();
    world.discoverSkill('scouting');
    world.trainWeapon('sword');
    world.trainWeapon('sword');
    talk(act);
    choose(act, 'dlg_1', 'about_classes');
    const classes = world.events.at(-1)!;
    if (classes.kind !== 'dialogue_line') throw new Error('line expected');
    // A class the character can take now is an action-bound choice, same name as the server fixture.
    expect(classes.payload.choices.map((c) => c.choice_id)).toContain('pick_warrior');
    expect(choose(act, 'dlg_1', 'pick_warrior').status).toBe('accepted');
    expect(world.snapshot().character.job).toBe('warrior');
    const tail = world.events.slice(-3).map((e) => e.kind);
    expect(tail).toEqual(['class_chosen', 'dialogue_line', 'dialogue_ended']);
    const final = world.events.at(-2)!;
    if (final.kind !== 'dialogue_line') throw new Error('line expected');
    expect(final.payload).toMatchObject({ ends: true, choices: [] });
    expect(kinds().filter((k) => k === 'dialogue_ended')).toHaveLength(1);
  });

  it('dialogue_end closes with left and repeating it adds no event', () => {
    const { world, act, last } = setup();
    talk(act);
    expect(act({ action_id: 'dialogue_end', target_id: 'dlg_1' }).status).toBe('accepted');
    expect(last()).toMatchObject({ kind: 'dialogue_ended', payload: { outcome: 'left' } });
    const n = world.events.length;
    expect(act({ action_id: 'dialogue_end', target_id: 'dlg_1' }).status).toBe('accepted');
    expect(world.events).toHaveLength(n);
  });

  it('a new talk closes the open one as interrupted', () => {
    const { act, world } = setup();
    talk(act);
    talk(act, 'gate_captain');
    expect(world.events.map((e) => e.kind)).toEqual([
      'dialogue_line',
      'dialogue_ended',
      'dialogue_line',
    ]);
    expect(world.events[1]).toMatchObject({ payload: { outcome: 'interrupted' } });
  });

  it('error codes: NOT_AT_NPC, TARGET_NOT_FOUND, INVALID_ACTION', () => {
    const { act } = setup();
    expect(talk(act, 'forest_herbalist')).toMatchObject({ code: 'NOT_AT_NPC' });
    expect(talk(act, 'nobody')).toMatchObject({ code: 'TARGET_NOT_FOUND' });
    talk(act);
    expect(choose(act, 'dlg_999', 'bye')).toMatchObject({ code: 'TARGET_NOT_FOUND' });
    expect(choose(act, 'dlg_1', 'free_text')).toMatchObject({ code: 'INVALID_ACTION' });
    expect(act({ action_id: 'dialogue_end', target_id: 'dlg_999' })).toMatchObject({
      code: 'TARGET_NOT_FOUND',
    });
  });
});

describe('mock class offers (contract only, server state logic comes later)', () => {
  it('has no expiry: it stays until the server withdraws it', () => {
    const { world } = setup();
    const id = world.offerClass('warrior');
    expect(id).toBe('offer_realization_warrior');
    expect(world.events.at(-1)).toMatchObject({
      kind: 'class_offer_available',
      text: '전직이 가능합니다.',
      payload: { class_id: 'warrior', source: 'realization', source_kind: 'template' },
    });
    expect(world.snapshot().class_offers).toHaveLength(1);
    expect(world.withdrawClassOffer(id)).toBe(true);
    expect(world.events.at(-1)).toMatchObject({
      kind: 'class_offer_withdrawn',
      text: '제안이 사라졌다.',
      payload: { offer_id: id },
    });
    expect(world.snapshot().class_offers).toBeUndefined();
    expect(world.withdrawClassOffer(id)).toBe(false);
  });

  it('choosing the offered class (assumed: choose_class + class_id) withdraws the offers', () => {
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
    talk(act);
    act({ action_id: 'dialogue_end', target_id: 'dlg_1' });
    world.withdrawClassOffer('offer_realization_warrior');
    for (const e of world.events) expect(decodeServerMessage(JSON.stringify(e)).type).toBe('event');
    expect(decodeSnapshot(JSON.parse(JSON.stringify(world.snapshot()))).npcs_here).toHaveLength(2);
  });

  it('an old server without the fields: no NPCs, no offers', () => {
    const old: Record<string, unknown> = { ...world0() };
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

  it('drops dialogue frames missing what the panel needs; an outcome is optional', () => {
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
      decodeEvent({ seq: 1, text: '', kind: 'dialogue_ended', payload: { dialogue_id: 'd' } }),
    ).not.toBeNull();
  });
});

function world0() {
  return JSON.parse(JSON.stringify(new MockWorld().snapshot())) as ReturnType<
    MockWorld['snapshot']
  >;
}
