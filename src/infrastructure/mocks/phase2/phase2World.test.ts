import type { ActionDraft } from '@/domain/actions';
import { MockWorld } from '../mockWorld';

function setup(scenario: 'default' | 'fresh' = 'default') {
  const world = new MockWorld({ scenario });
  let n = 0;
  const act = (draft: ActionDraft) => {
    const res = world.submit({
      ...draft,
      expected_state_version: world.snapshot().state_version,
      idempotency_key: `k-${(n += 1)}`,
    });
    return res.body;
  };
  return { world, act };
}

describe('mock PHASE 2 world', () => {
  it('equipping changes effective stats at once and swaps the old item into the bag', () => {
    const { world, act } = setup();
    const before = world.snapshot().character;
    expect(before.effective_stats?.attack).toBe(before.stats.attack + 2);
    expect(act({ action_id: 'equip_item', target_id: 'iron_sword', slot: 'weapon' }).status).toBe(
      'accepted',
    );
    const after = world.snapshot().character;
    expect(after.equipment?.weapon).toBe('iron_sword');
    expect(after.effective_stats?.attack).toBe(after.stats.attack + 5);
    expect(after.inventory.stacks.some((s) => s.item === 'worn_sword')).toBe(true);
    expect(after.inventory.stacks.some((s) => s.item === 'iron_sword')).toBe(false);
    expect(world.events.at(-1)?.kind).toBe('equipment_changed');
  });

  it('rejects the wrong slot, a missing item and a too-low level', () => {
    const { act, world } = setup();
    expect(
      act({ action_id: 'equip_item', target_id: 'leather_armor', slot: 'weapon' }),
    ).toMatchObject({ code: 'SLOT_MISMATCH' });
    expect(act({ action_id: 'equip_item', target_id: 'moon_stone', slot: 'weapon' })).toMatchObject(
      { code: 'ITEM_NOT_FOUND' },
    );
    world.dropLoot('war_hammer', 1);
    expect(world.snapshot().character.inventory.stacks.some((s) => s.item === 'war_hammer')).toBe(
      true,
    );
    expect(act({ action_id: 'equip_item', target_id: 'war_hammer', slot: 'weapon' })).toMatchObject(
      { code: 'LEVEL_TOO_LOW' },
    );
  });

  it('a full bag keeps the drop as pending loot and claiming needs room', () => {
    const { world, act } = setup();
    const free = 24 - world.snapshot().character.inventory.stacks.length;
    for (let i = 0; i < free; i += 1) world.dropLoot(`filler_${i}`, 1);
    expect(world.snapshot().character.inventory.stacks).toHaveLength(24);
    world.dropLoot('bone', 2);
    expect(world.snapshot().pending_loot).toEqual([
      expect.objectContaining({ item: 'bone', count: 2 }),
    ]);
    expect(world.snapshot().available_actions).toContain('claim_loot');
    expect(act({ action_id: 'claim_loot', target_id: 'bone' })).toMatchObject({ code: 'BAG_FULL' });
    act({ action_id: 'discard_item', target_id: 'filler_0', count: 1 });
    expect(act({ action_id: 'claim_loot', target_id: 'bone' }).status).toBe('accepted');
    expect(world.snapshot().pending_loot).toEqual([]);
  });

  it('use_item heals and consumes one', () => {
    const { world, act } = setup();
    const hp = world.snapshot().character.hp;
    act({ action_id: 'use_item', target_id: 'health_potion' });
    const c = world.snapshot().character;
    expect(c.hp).toBeGreaterThan(hp);
    expect(c.inventory.stacks.find((s) => s.item === 'health_potion')?.count).toBe(1);
  });

  it('skills are invisible until discovered; mastery shows a quantised fill', () => {
    const { world } = setup();
    expect(world.snapshot().catalog?.skills).toEqual([]);
    expect(world.snapshot().character.skill_progress).toEqual([]);
    expect(world.discoverSkill('scouting')).toBe(true);
    expect(world.discoverSkill('scouting')).toBe(false);
    const snap = world.snapshot();
    expect(snap.catalog?.skills.map((s) => s.id)).toEqual(['scouting']);
    expect(snap.character.skill_progress).toEqual([{ skill: 'scouting', mastery: 1, fill: 0 }]);
    world.trainSkill('scouting');
    expect(world.snapshot().character.skill_progress?.[0]?.fill).toBe(0.25);
    expect(world.events.at(-1)?.kind).toBe('skill_discovered');
  });

  it('starting weapon keeps the job; a class turns selectable only after proficiency and a skill', () => {
    const { world, act } = setup('fresh');
    const s0 = world.snapshot();
    expect(s0.character.starting_weapon_chosen).toBe(false);
    expect(s0.character.starting_weapon_options).toHaveLength(4);
    expect(s0.available_actions).toContain('choose_starting_weapon');
    expect(act({ action_id: 'choose_starting_weapon', target_id: 'hunting_bow' }).status).toBe(
      'accepted',
    );
    expect(act({ action_id: 'choose_starting_weapon', target_id: 'dagger' })).toMatchObject({
      code: 'STARTING_WEAPON_ALREADY_CHOSEN',
    });
    let c = world.snapshot().character;
    expect(c.job).toBe('adventurer');
    expect(c.weapon_proficiency).toEqual([{ weapon_type: 'bow', level: 1, progress: 0 }]);
    expect(c.class_options ?? []).toEqual([]);
    expect(act({ action_id: 'choose_class', target_id: 'ranger' })).toMatchObject({
      code: 'CLASS_REQUIREMENT_NOT_MET',
    });

    world.trainWeapon('bow');
    world.trainWeapon('bow');
    world.discoverSkill('scouting');
    const snap = world.snapshot();
    expect(snap.character.class_options).toEqual([{ job: 'ranger' }]);
    expect(snap.available_actions).toContain('choose_class');
    expect(act({ action_id: 'choose_class', target_id: 'ranger' }).status).toBe('accepted');
    c = world.snapshot().character;
    expect(c.job).toBe('ranger');
    expect(world.snapshot().available_actions).not.toContain('choose_class');
  });

  it('runs a dungeon from entrance to clear, then sells loot at the shop', () => {
    const { world, act } = setup();
    expect(world.snapshot().dungeon_entrances?.[0]?.dungeon_id).toBe('abandoned_mine');
    expect(act({ action_id: 'enter_dungeon', target_id: 'abandoned_mine' }).status).toBe(
      'accepted',
    );
    expect(act({ action_id: 'enter_dungeon', target_id: 'abandoned_mine' })).toMatchObject({
      code: 'ALREADY_IN_DUNGEON',
    });
    expect(act({ action_id: 'choose_room', target_id: 'room_2' }).status).toBe('accepted');
    expect(act({ action_id: 'choose_room', target_id: 'room_3a' })).toMatchObject({
      code: 'ROOM_NOT_AVAILABLE',
    });
    expect(act({ action_id: 'resolve_trap', choice: 'attempt' }).status).toBe('accepted');
    act({ action_id: 'choose_room', target_id: 'room_3b' });
    act({ action_id: 'choose_room', target_id: 'room_4' });
    const snap = world.snapshot();
    expect(snap.dungeon).toBeNull();
    expect(snap.character.inventory.stacks.some((s) => s.item === 'miner_pick')).toBe(true);
    expect(snap.dungeon_entrances?.[0]?.cooldown_until_seconds).toBeGreaterThan(
      snap.clock.game_time_seconds,
    );
    expect(act({ action_id: 'enter_dungeon', target_id: 'abandoned_mine' })).toMatchObject({
      code: 'DUNGEON_COOLDOWN',
    });
    expect(world.events.map((e) => e.kind)).toContain('dungeon_cleared');

    const gold = snap.character.gold;
    expect(act({ action_id: 'sell_bulk', filter: 'materials' }).status).toBe('accepted');
    const after = world.snapshot();
    expect(after.character.gold).toBeGreaterThan(gold);
    expect(after.character.inventory.stacks.some((s) => s.item === 'wolf_pelt')).toBe(false);
    expect(act({ action_id: 'buy_item', target_id: 'health_potion', count: 99 })).toMatchObject({
      code: 'NOT_ENOUGH_GOLD',
    });
  });

  it('refuses to sell equipped gear with INVALID_ACTION', () => {
    const { world, act } = setup();
    expect(world.snapshot().shop).not.toBeNull();
    const weapon = world.snapshot().character.equipment?.weapon;
    expect(weapon).toBeTruthy();
    expect(act({ action_id: 'sell_item', target_id: weapon!, count: 1 })).toMatchObject({
      status: 'rejected',
      code: 'INVALID_ACTION',
    });
  });

  it('shop actions need the shop', () => {
    const { world, act } = setup();
    act({ action_id: 'move_to_location', target_id: 'north_forest' });
    expect(world.snapshot().shop).toBeNull();
    expect(act({ action_id: 'sell_item', target_id: 'wolf_pelt', count: 1 })).toMatchObject({
      code: 'NOT_AT_SHOP',
    });
  });
});

describe('mock skill secrecy (D-035)', () => {
  it('a fresh snapshot carries no skill definition, name or hint before discovery', () => {
    const text = JSON.stringify(new MockWorld().snapshot());
    for (const word of ['scouting', '정찰의', '흔적과 기척', 'requirements', 'mastery_effects']) {
      expect(text).not.toContain(word);
    }
  });
});
