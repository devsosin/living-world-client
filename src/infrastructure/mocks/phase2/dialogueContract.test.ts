import { ACTION_IDS, ERROR_STATUS, type ActionDraft } from '@/domain/actions';
import { decodeSnapshot } from '@/infrastructure/http/decode';
import { decodeEvent, decodeServerMessage } from '@/infrastructure/realtime/decode';
import { MockWorld } from '../mockWorld';

// Copied from server `crates/protocol/fixtures/dialogue/` (server PR #316, SRV-171).
const files = import.meta.glob('./fixtures/dialogue/*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;
const fx = (name: string) => files[`./fixtures/dialogue/${name}.json`] as never;
const keys = (o: unknown) => Object.keys(o as object).sort();

describe('dialogue contract (server fixtures)', () => {
  it('has the whole fixture set', () => {
    expect(Object.keys(files)).toHaveLength(12);
  });

  it.each(['talk_npc', 'dialogue_choose', 'dialogue_end'])(
    'action_%s is a known action',
    (name) => {
      const req = fx(`action_${name}`) as ActionDraft & { expected_state_version: number };
      expect(ACTION_IDS).toContain(req.action_id);
      expect(typeof req.target_id).toBe('string');
      // The server takes the conversation id in `target_id`; `choice_id` is the only new field.
      expect(req.action_id === 'dialogue_choose' ? typeof req.choice_id : req.choice_id).toBe(
        req.action_id === 'dialogue_choose' ? 'string' : undefined,
      );
    },
  );

  it('NOT_AT_NPC is a mapped 422', () => {
    expect(ERROR_STATUS.NOT_AT_NPC).toBe(422);
  });

  it.each(['dialogue_line', 'dialogue_ended', 'class_offer_available', 'class_offer_withdrawn'])(
    'event_%s decodes',
    (name) => {
      const body = fx(`event_${name}`);
      expect(decodeEvent(body)).not.toBeNull();
      expect(decodeServerMessage(JSON.stringify(body)).type).toBe('event');
    },
  );

  it('snapshot fragments npcs_here and class_offers keep every fixture entry', () => {
    const snap = decodeSnapshot({
      ...JSON.parse(JSON.stringify(new MockWorld().snapshot())),
      npcs_here: fx('npcs_here'),
      class_offers: fx('class_offers'),
    });
    expect(snap.npcs_here).toHaveLength(2);
    expect(snap.npcs_here?.[1]).toMatchObject({ role: 'watch', can_talk: false });
    expect(snap.class_offers?.[0]).toMatchObject({ from_npc_id: 'class_instructor' });
    expect(snap.class_offers).toHaveLength(2);
  });

  it('decodes the event-job offer notice and the NPC task event (server fixtures)', () => {
    const offer = decodeEvent(fx('event_class_offer_available_event'));
    expect(offer).toMatchObject({
      kind: 'class_offer_available',
      payload: { class_id: 'sentinel', source: 'event', source_kind: 'template' },
    });
    expect(offer?.text).toContain('전직이 가능합니다');
    const done = fx('event_npc_event_completed');
    expect(decodeEvent(done)).toMatchObject({
      kind: 'npc_event_completed',
      payload: { event_id: 'gate_patrol', npc_id: 'gate_captain' },
    });
    expect(decodeServerMessage(JSON.stringify(done)).type).toBe('event');
  });

  it('keeps the open dialogue of a snapshot', () => {
    const snap = decodeSnapshot({
      ...JSON.parse(JSON.stringify(new MockWorld().snapshot())),
      dialogue: fx('snapshot_dialogue'),
    });
    expect(snap.dialogue).toMatchObject({ dialogue_id: 'dlg_7', npc_id: 'class_instructor' });
    expect(snap.dialogue?.choices.map((c) => c.choice_id)).toEqual(['ask_offer', 'bye']);
  });

  it('the mock speaks the same shapes as the server', () => {
    const world = new MockWorld();
    const act = (d: ActionDraft) =>
      world.submit({
        ...d,
        expected_state_version: world.snapshot().state_version,
        idempotency_key: Math.random().toString(),
      });
    act({ action_id: 'talk_npc', target_id: 'class_instructor' });
    const line = JSON.parse(JSON.stringify(world.events.at(-1)));
    const fxLine = fx('event_dialogue_line') as { payload: { line: unknown; choices: unknown[] } };
    expect(keys(line)).toEqual(keys(fxLine));
    expect(keys(line.payload)).toEqual(keys(fxLine.payload));
    expect(keys(line.payload.line)).toEqual(keys(fxLine.payload.line));
    expect(keys(line.payload.choices[0])).toEqual(keys(fxLine.payload.choices[0]));
    // Same start line and first choices as the server fixture.
    expect(line.payload).toEqual((fxLine as { payload: unknown }).payload);
    act({ action_id: 'dialogue_end', target_id: 'dlg_1' });
    const ended = JSON.parse(JSON.stringify(world.events.at(-1)));
    expect(keys(ended.payload)).toEqual(
      keys((fx('event_dialogue_ended') as { payload: object }).payload),
    );
    expect(world.snapshot().npcs_here?.[0]).toEqual((fx('npcs_here') as unknown[])[0]);
    world.offerClass('merchant', 'realization');
    const offer = JSON.parse(JSON.stringify(world.events.at(-1)));
    expect(offer.payload).toEqual(
      (fx('event_class_offer_available') as { payload: unknown }).payload,
    );
    world.withdrawClassOffer('offer_realization_merchant');
    expect(world.events.at(-1)).toMatchObject({
      text: (fx('event_class_offer_withdrawn') as { text: string }).text,
    });
  });
});
