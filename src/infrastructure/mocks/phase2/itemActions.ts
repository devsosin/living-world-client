import type { Character, Job } from '@/domain/character';
import { withdrawOffer } from './dialogue';
import { slotsFor } from '@/domain/bagView';
import type { EquipSlot } from '@/domain/items';
import { EQUIP_SLOTS } from '@/domain/items';
import type { Stats } from '@/domain/stats';
import type { MockResponse } from '../idempotency';
import { withObject } from '../narration';
import { accept, confirm, reject, type Ctx, type WorldState } from '../worldState';
import {
  CLASS_BY_WEAPON,
  CLASS_PROFICIENCY_LEVEL,
  DISCOVERABLE,
  HEAL_BY_ITEM,
  itemDef,
} from './catalog';
import { BAG_CAPACITY } from './state';

const capacity = (c: Character) => c.inventory.capacity ?? BAG_CAPACITY;
export const countOf = (c: Character, id: string) =>
  c.inventory.stacks.find((s) => s.item === id)?.count ?? 0;

/** How many of `count` fit into the bag (a new kind takes a free slot; an existing stack always fits). */
function fits(c: Character, id: string, count: number): number {
  return c.inventory.stacks.some((s) => s.item === id) || c.inventory.stacks.length < capacity(c)
    ? count
    : 0;
}

export function addToBag(c: Character, id: string, count: number): boolean {
  if (fits(c, id, count) === 0) return false;
  const stack = c.inventory.stacks.find((s) => s.item === id);
  if (stack) stack.count += count;
  else c.inventory.stacks.push({ item: id, count });
  return true;
}

export function removeFromBag(c: Character, id: string, count: number): boolean {
  const i = c.inventory.stacks.findIndex((s) => s.item === id);
  const stack = c.inventory.stacks[i];
  if (!stack || stack.count < count) return false;
  stack.count -= count;
  if (stack.count === 0) c.inventory.stacks.splice(i, 1);
  return true;
}

/** Key pouch (D-208): quest items sit apart from the bag, merge per item and never wait as pending loot. */
export function grantKeyItem(state: WorldState, id: string, count: number): void {
  const c = state.character;
  const stacks = (c.key_items ??= []);
  const held = stacks.find((s) => s.item === id);
  if (held) held.count += count;
  else stacks.push({ item: id, count });
  confirm(
    state,
    { kind: 'item_gained', payload: { item: id, count, source: 'quest' } },
    `${itemDef(id)?.name ?? id} ${count}개를 얻었다.`,
  );
}

/** The quest ended: every key item tied to it goes (`key_item_removed`, source `quest_end`). */
export function expireKeyItems(state: WorldState, questId: string): void {
  const c = state.character;
  for (const s of (c.key_items ?? []).filter((k) => itemDef(k.item)?.expires_with === questId)) {
    c.key_items = c.key_items!.filter((k) => k !== s);
    confirm(
      state,
      { kind: 'key_item_removed', payload: { item: s.item, count: s.count, source: 'quest_end' } },
      `${itemDef(s.item)?.name ?? s.item}이(가) 사라졌다.`,
    );
  }
  if (c.key_items?.length === 0) delete c.key_items;
}

export const isKeyItem = (c: { key_items?: { item: string }[] }, id: string | undefined) =>
  !!id && !!c.key_items?.some((k) => k.item === id);

/** Server refusal for a key item that was asked to be sold or dropped. */
export const keyItemRefusal = '의뢰 아이템은 팔거나 버릴 수 없다.';

/**
 * Item reward: into the bag, or waiting where it dropped when the bag is full (`loot_pending`).
 * The server decides this; the client only shows it.
 */
export function grantItem(state: WorldState, id: string, count: number, source: string): void {
  const name = itemDef(id)?.name ?? id;
  if (addToBag(state.character, id, count)) {
    confirm(
      state,
      { kind: 'item_gained', payload: { item: id, count, source } },
      `${name} ${count}개를 얻었다.`,
    );
    return;
  }
  const waiting = state.p2.pendingLoot.find((l) => l.item === id);
  if (waiting) waiting.count += count;
  else state.p2.pendingLoot.push({ item: id, count, gained_seq: state.seq + 1 });
  confirm(
    state,
    { kind: 'loot_pending', payload: { item: id, count } },
    `가방이 가득 차 ${name} ${count}개를 두고 왔다.`,
  );
}

/** Base stats plus the bonus of every equipped item (server `effective_stats`). */
export function effectiveStats(c: Character): Stats {
  const total = { ...c.stats };
  for (const slot of EQUIP_SLOTS) {
    const id = c.equipment?.[slot];
    const bonus = id ? itemDef(id)?.bonus : undefined;
    if (bonus) for (const k of Object.keys(total) as (keyof Stats)[]) total[k] += bonus[k];
  }
  return total;
}

/** Re-derives `effective_stats` and clamps HP/MP after an equipment change. */
export function refreshStats(c: Character): void {
  const e = effectiveStats(c);
  c.effective_stats = e;
  c.hp = Math.min(c.hp, e.max_hp);
  c.mp = Math.min(c.mp, e.max_mp);
}

export function equipItem(
  { state }: Ctx,
  id: string | undefined,
  slot: EquipSlot | undefined,
): MockResponse {
  const c = state.character;
  const def = id ? itemDef(id) : undefined;
  if (!id || !def || countOf(c, id) < 1)
    return reject(state, 'ITEM_NOT_FOUND', '가방에 그런 아이템이 없다.');
  const allowed = slotsFor(def);
  const target = slot ?? allowed[0];
  if (def.kind !== 'equipment' || !target || !allowed.includes(target)) {
    return reject(state, 'SLOT_MISMATCH', '이 장비는 그 칸에 끼울 수 없다.');
  }
  if (c.level < (def.required_level ?? 1)) {
    return reject(state, 'LEVEL_TOO_LOW', `레벨 ${def.required_level}부터 쓸 수 있다.`);
  }
  const equipment = (c.equipment ??= {
    weapon: null,
    armor: null,
    accessory_1: null,
    accessory_2: null,
  });
  const previous = equipment[target];
  removeFromBag(c, id, 1);
  if (previous && !addToBag(c, previous, 1)) {
    addToBag(c, id, 1);
    return reject(state, 'BAG_FULL', '가방에 빈 칸이 없다.');
  }
  equipment[target] = id;
  refreshStats(c);
  confirm(
    state,
    { kind: 'equipment_changed', payload: { slot: target, from: previous, to: id } },
    `${withObject(def.name)} 장비했다.`,
  );
  return accept(state, null, 0);
}

export function unequipItem({ state }: Ctx, slot: EquipSlot | undefined): MockResponse {
  const c = state.character;
  const id = slot ? c.equipment?.[slot] : null;
  if (!slot || !id || !c.equipment) return reject(state, 'ITEM_NOT_FOUND', '그 칸에 장비가 없다.');
  if (!addToBag(c, id, 1)) return reject(state, 'BAG_FULL', '가방에 빈 칸이 없다.');
  c.equipment[slot] = null;
  refreshStats(c);
  confirm(
    state,
    { kind: 'equipment_changed', payload: { slot, from: id, to: null } },
    `${withObject(itemDef(id)?.name ?? id)} 벗었다.`,
  );
  return accept(state, null, 0);
}

export function consumeItem({ state }: Ctx, id: string | undefined): MockResponse {
  const c = state.character;
  const def = id ? itemDef(id) : undefined;
  if (!id || !def || countOf(c, id) < 1)
    return reject(state, 'ITEM_NOT_FOUND', '가방에 그런 아이템이 없다.');
  const heal = HEAL_BY_ITEM[id];
  if (!def.usable || heal === undefined)
    return reject(state, 'INVALID_ACTION', '쓸 수 없는 아이템이다.');
  removeFromBag(c, id, 1);
  c.hp = Math.min((c.effective_stats ?? c.stats).max_hp, c.hp + heal);
  confirm(
    state,
    { kind: 'item_used', payload: { item: id, hp: c.hp } },
    `${withObject(def.name)} 사용했다.`,
  );
  return accept(state, null, 0);
}

export function discardItem({ state }: Ctx, id: string | undefined, count = 1): MockResponse {
  if (isKeyItem(state.character, id)) return reject(state, 'INVALID_ACTION', keyItemRefusal);
  if (!id || !removeFromBag(state.character, id, Math.max(1, count))) {
    return reject(state, 'ITEM_NOT_FOUND', '가방에 그런 아이템이 없다.');
  }
  confirm(
    state,
    { kind: 'loot_discarded', payload: { item: id, count: Math.max(1, count) } },
    `${itemDef(id)?.name ?? id} ${Math.max(1, count)}개를 버렸다.`,
  );
  return accept(state, null, 0);
}

/** Moves waiting loot into the bag as far as it fits. */
export function claimLoot({ state }: Ctx, id: string | undefined): MockResponse {
  const waiting = state.p2.pendingLoot.find((l) => l.item === id);
  if (!waiting) return reject(state, 'ITEM_NOT_FOUND', '보류된 전리품이 아니다.');
  if (!addToBag(state.character, waiting.item, waiting.count)) {
    return reject(state, 'BAG_FULL', '가방에 빈 칸이 없다.');
  }
  state.p2.pendingLoot = state.p2.pendingLoot.filter((l) => l !== waiting);
  confirm(
    state,
    { kind: 'item_gained', payload: { item: waiting.item, count: waiting.count, source: 'loot' } },
    `${itemDef(waiting.item)?.name ?? waiting.item} ${waiting.count}개를 챙겼다.`,
  );
  return accept(state, null, 0);
}

export function chooseStartingWeapon({ state }: Ctx, id: string | undefined): MockResponse {
  const c = state.character;
  if (c.starting_weapon_chosen) {
    return reject(state, 'STARTING_WEAPON_ALREADY_CHOSEN', '시작 무기는 이미 골랐다.');
  }
  const option = c.starting_weapon_options?.find((o) => o.item === id);
  if (!option) return reject(state, 'ITEM_NOT_FOUND', '고를 수 없는 무기다.');
  c.starting_weapon_chosen = true;
  delete c.starting_weapon_options;
  c.equipment = { weapon: option.item, armor: null, accessory_1: null, accessory_2: null };
  c.weapon_proficiency = [{ weapon_type: option.weapon_type, level: 1, progress: 0 }];
  refreshStats(c);
  confirm(
    state,
    { kind: 'starting_weapon_chosen', payload: { weapon: option.item } },
    `${withObject(itemDef(option.item)?.name ?? option.item)} 쥐었다.`,
  );
  return accept(state, null, 0);
}

/** `choose_class` (from the adventurer) and `advance_class` (afterwards) both take one of `class_options`. */
export function chooseClass(
  { state }: Ctx,
  job: string | undefined,
  advancing: boolean,
): MockResponse {
  const c = state.character;
  // An open offer names a class the character may take even when `class_options` is empty.
  const option =
    c.class_options?.find((o) => o.job === job) ??
    (state.p2.offers.some((o) => o.class_id === job) ? { job: job as Job } : undefined);
  if (!option || (c.job === 'adventurer') === advancing) {
    return reject(state, 'CLASS_REQUIREMENT_NOT_MET', '아직 그 길에 설 수 없다.');
  }
  const from: Job = c.job;
  c.job = option.job;
  c.class_options = [];
  const withdrawn = state.p2.offers.map((o) => o.offer_id);
  confirm(
    state,
    advancing
      ? { kind: 'class_advanced', payload: { from, to: option.job } }
      : { kind: 'class_chosen', payload: { to: option.job } },
    advancing ? '새로운 길에 올랐다.' : '직업의 길을 택했다.',
  );
  // The job changed, so every open offer's requirement is re-checked: none survives in the mock.
  for (const id of withdrawn) withdrawOffer(state, id);
  return accept(state, null, 0);
}

/**
 * Mock rule for D-029: a class becomes selectable once a weapon family reaches the level AND the
 * player has discovered at least one skill. Only while still an adventurer.
 */
export function refreshClassOptions(state: WorldState): void {
  const c = state.character;
  if (c.job !== 'adventurer' || state.p2.discoveredSkills.length === 0) return;
  const ready = (c.weapon_proficiency ?? []).filter((p) => p.level >= CLASS_PROFICIENCY_LEVEL);
  c.class_options = ready.map((p) => ({ job: CLASS_BY_WEAPON[p.weapon_type] }));
}

/** Test/dev shortcut: the world reveals a skill (`skill_discovered`), as a trail or a fight would. */
export function discoverSkill(state: WorldState, id: string): boolean {
  const def = DISCOVERABLE[id];
  if (!def || state.p2.discoveredSkills.some((s) => s.id === id)) return false;
  state.p2.discoveredSkills.push(structuredClone(def));
  const c = state.character;
  c.skills.push(id);
  (c.skill_progress ??= []).push({ skill: id, mastery: 1, fill: 0 });
  confirm(
    state,
    { kind: 'skill_discovered', payload: { skill: id } },
    `${def.name}의 감을 얻었다.`,
  );
  refreshClassOptions(state);
  return true;
}

/** Test/dev shortcut: one quantised step of mastery (fill 0 → .25 → .5 → .75 → next level). */
export function trainSkill(state: WorldState, id: string): boolean {
  const p = state.character.skill_progress?.find((s) => s.skill === id);
  if (!p) return false;
  const next = (p.fill ?? 0) + 0.25;
  if (next >= 1) {
    p.mastery += 1;
    p.fill = 0;
    confirm(
      state,
      { kind: 'skill_mastery_up', payload: { skill: id, level: p.mastery } },
      '더 익숙해졌다.',
    );
  } else {
    p.fill = next as 0.25 | 0.5 | 0.75;
    state.version += 1; // the bar moved; the server logs no event for it
  }
  return true;
}

/** Test/dev shortcut: weapon proficiency goes up one level (`weapon_proficiency_up`). */
export function trainWeapon(
  state: WorldState,
  type: 'sword' | 'staff' | 'dagger' | 'bow',
): boolean {
  const c = state.character;
  if (!c.starting_weapon_chosen) return false;
  const list = (c.weapon_proficiency ??= []);
  let p = list.find((x) => x.weapon_type === type);
  if (!p) list.push((p = { weapon_type: type, level: 0, progress: 0 }));
  p.level += 1;
  p.progress = 0;
  confirm(
    state,
    { kind: 'weapon_proficiency_up', payload: { weapon_type: type, level: p.level } },
    '숙련이 올랐다.',
  );
  refreshClassOptions(state);
  return true;
}

/** Test/dev shortcut: an enemy used a skill on the player (`skill_seen`). Named and usable-never until learned (D-068). */
export function seeSkill(state: WorldState, id: string): boolean {
  const def = DISCOVERABLE[id];
  if (!def || state.p2.discoveredSkills.some((s) => s.id === id)) return false;
  state.p2.discoveredSkills.push({
    id: def.id,
    name: def.name,
    kind: def.kind,
    description: def.description,
    learned: false,
    hint: '몸으로 겪어 본 뒤, 비슷한 동작을 따라 해 보면 감이 올지도 모른다.',
  });
  confirm(
    state,
    { kind: 'skill_seen', payload: { skill: id, source: 'enemy' } },
    `${def.name}이라는 기술을 목격했다.`,
  );
  return true;
}

/** Test/dev shortcut: a seen skill's hidden condition is met (`skill_learned`); it becomes usable at mastery 1. */
export function learnSkill(state: WorldState, id: string): boolean {
  const def = state.p2.discoveredSkills.find((s) => s.id === id);
  if (!def || def.learned !== false) return false;
  const full = DISCOVERABLE[id];
  Object.assign(def, { ...full, learned: true });
  delete def.hint;
  const c = state.character;
  c.skills.push(id);
  (c.skill_progress ??= []).push({ skill: id, mastery: 1, fill: 0 });
  confirm(state, { kind: 'skill_learned', payload: { skill: id } }, `${def.name}을(를) 익혔다.`);
  refreshClassOptions(state);
  return true;
}
