import type { Unit } from '@/domain/army';
import type { Catalog } from '@/domain/items';
import { decodeSnapshot } from '@/infrastructure/http/decode';
import { decodeBattleMessage } from '@/infrastructure/realtime/decodeBattle';
import { decodeEvent } from '@/infrastructure/realtime/decode';
import { MockWorld } from '../mockWorld';
import army from './fixtures/army_tamed_units.json';
import catalogSkills from './fixtures/catalog_unit_skills.json';
import startedGrowth from '../battle/fixtures/battle_started_with_tamed_growth_event.json';
import startedLook from '../battle/fixtures/battle_started_with_appearance_event.json';
import skillFrame from '../battle/fixtures/battle_frame_unit_skill_used.json';

// Fixtures are copied from server `crates/protocol/fixtures/{phase2,battle}/` (server PR #183).
const events = import.meta.glob('./fixtures/event_{unit_xp,unit_level,unit_skill,bond}*.json', {
  eager: true,
  import: 'default',
}) as Record<string, unknown>;

describe('tamed growth contract (server fixtures)', () => {
  it('reads the army growth fields and the unit skill catalog from a snapshot', () => {
    const snap = decodeSnapshot({
      ...new MockWorld().snapshot(),
      army,
      catalog: catalogSkills,
    });
    const [wolf, boar, capped] = snap.army.units as [Unit, Unit, Unit];
    expect(wolf).toMatchObject({ level: 3, xp: 210, xp_to_next: 90, level_cap: 4, bond: 28 });
    expect(wolf.skills).toEqual(['pack_hunt']);
    expect(boar.skills).toBeUndefined();
    expect(capped.xp_to_next).toBeUndefined();
    expect((snap.catalog as Catalog).unit_skills?.[0]).toMatchObject({
      id: 'pack_hunt',
      unlock_level: 3,
    });
  });

  it('an old army without growth fields still decodes', () => {
    const base = new MockWorld().snapshot();
    const old = {
      units: [
        {
          id: 5,
          name: '용병',
          kind: { type: 'mercenary' },
          stats: army.units[0]!.stats,
          hp: 10,
          status: 'ready',
        },
      ],
    };
    expect(decodeSnapshot({ ...base, army: old }).army.units[0]?.level).toBeUndefined();
  });

  it.each(Object.entries(events))('%s is a known event', (_name, body) => {
    expect(decodeEvent(body)).not.toBeNull();
  });

  it('carries the four growth kinds', () => {
    const kinds = Object.values(events).map((e) => decodeEvent(e)?.kind);
    expect(new Set(kinds)).toEqual(
      new Set(['unit_xp_gained', 'unit_level_up', 'unit_skill_unlocked', 'bond_changed']),
    );
  });

  it('keeps level, skills and appearance of battle units; the frame keeps unit_skill_used', () => {
    const grown = startedGrowth.payload.units[1]!;
    expect(grown).toMatchObject({ level: 3, skills: [{ id: 'pack_hunt' }] });
    expect(startedLook.payload.units[1]!.appearance).toEqual({ mercenary: true });
    const msg = decodeBattleMessage(skillFrame);
    expect(msg?.kind === 'battle_frame' && msg.events.map((e) => e.type)).toEqual([
      'unit_skill_used',
      'attacked',
    ]);
  });
});

describe('MockWorld growth sequence', () => {
  it('a captured wolf gains XP, levels up, unlocks its skill and bonds, in server order', () => {
    const world = new MockWorld();
    world.settleTamed([{ id: 40, species: 'wolf', hp: 40, max_hp: 40 }]);
    const before = world.snapshot().seq;
    expect(world.growTamed(200)).toBe(true);
    const snap = world.snapshot();
    const kinds =
      snap.army.units.length && world.events.filter((e) => e.seq > before).map((e) => e.kind);
    expect(kinds).toEqual([
      'unit_xp_gained',
      'unit_level_up',
      'unit_skill_unlocked',
      'bond_changed',
    ]);
    expect(snap.army.units[0]).toMatchObject({ level: 3, skills: ['pack_hunt'], bond: 22 });
  });
});
