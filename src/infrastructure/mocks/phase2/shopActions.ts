import type { Shop } from '@/domain/places';
import type { MockResponse } from '../idempotency';
import { accept, confirm, reject, type Ctx } from '../worldState';
import { itemDef } from './catalog';
import { addToBag, countOf, isKeyItem, keyItemRefusal, removeFromBag } from './itemActions';

const SELL_RATE = 0.4;
const SHOP_PLACE = 'gate';

export const MOCK_SHOP: Shop = {
  shop_id: 'gate_shop',
  sell_rate: SELL_RATE,
  stock: [
    { item: 'health_potion', price: 30 },
    { item: 'leather_armor', price: 80 },
    { item: 'chain_mail', price: 220 },
    { item: 'copper_ring', price: 70 },
  ],
};

export const atShop = ({ state }: Ctx) =>
  state.character.position.type === 'at_node' &&
  state.character.position.location === SHOP_PLACE &&
  !state.p2.dungeon;

const sellPrice = (item: string, count = 1) =>
  Math.floor(((itemDef(item)?.value ?? 0) * count * Math.round(SELL_RATE * 100)) / 100);

export function buyItem(ctx: Ctx, id: string | undefined, count = 1): MockResponse {
  const { state } = ctx;
  if (!atShop(ctx)) return reject(state, 'NOT_AT_SHOP', '여기에는 상점이 없다.');
  const entry = MOCK_SHOP.stock.find((s) => s.item === id);
  if (!entry) return reject(state, 'ITEM_NOT_FOUND', '그런 물건은 팔지 않는다.');
  const qty = Math.max(1, count);
  const cost = entry.price * qty;
  if (state.character.gold < cost) return reject(state, 'NOT_ENOUGH_GOLD', '골드가 모자란다.');
  if (!addToBag(state.character, entry.item, qty))
    return reject(state, 'BAG_FULL', '가방에 빈 칸이 없다.');
  state.character.gold -= cost;
  const name = itemDef(entry.item)?.name ?? entry.item;
  confirm(
    state,
    {
      kind: 'shop_traded',
      payload: { kind: 'buy', item: entry.item, count: qty, gold_change: -cost },
    },
    `${name} ${qty}개를 샀다.`,
  );
  return accept(state, null, 0);
}

export function sellItem(ctx: Ctx, id: string | undefined, count = 1): MockResponse {
  const { state } = ctx;
  if (!atShop(ctx)) return reject(state, 'NOT_AT_SHOP', '여기에는 상점이 없다.');
  const qty = Math.max(1, count);
  if (isKeyItem(state.character, id)) return reject(state, 'INVALID_ACTION', keyItemRefusal);
  const equipped = Object.values(state.character.equipment ?? {}).includes(id ?? null);
  if (id && equipped && countOf(state.character, id) < qty) {
    return reject(state, 'INVALID_ACTION', '착용 중인 장비는 팔 수 없다. 먼저 벗으세요.');
  }
  if (!id || countOf(state.character, id) < qty) {
    return reject(state, 'ITEM_NOT_FOUND', '가방에 그런 아이템이 없다.');
  }
  removeFromBag(state.character, id, qty);
  const gain = sellPrice(id, qty);
  state.character.gold += gain;
  confirm(
    state,
    { kind: 'shop_traded', payload: { kind: 'sell', item: id, count: qty, gold_change: gain } },
    `${itemDef(id)?.name ?? id} ${qty}개를 팔았다.`,
  );
  return accept(state, null, 0);
}

export function sellBulk(ctx: Ctx, filter: string | undefined): MockResponse {
  const { state } = ctx;
  if (!atShop(ctx)) return reject(state, 'NOT_AT_SHOP', '여기에는 상점이 없다.');
  if (filter !== 'materials')
    return reject(state, 'INVALID_ACTION', '알 수 없는 일괄 판매 조건이다.');
  const stacks = state.character.inventory.stacks.filter(
    (s) => itemDef(s.item)?.kind === 'material',
  );
  const gain = stacks.reduce((sum, s) => sum + sellPrice(s.item, s.count), 0);
  for (const s of stacks) removeFromBag(state.character, s.item, s.count);
  state.character.gold += gain;
  confirm(
    state,
    { kind: 'shop_traded', payload: { kind: 'sell_bulk', gold_change: gain } },
    '재료를 모두 팔았다.',
  );
  return accept(state, null, 0);
}
