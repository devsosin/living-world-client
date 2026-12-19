import { useState } from 'react';
import { actionLabel } from '@/domain/actionView';
import type { ActionDraft, ActionId } from '@/domain/actions';
import { compareBonus, defaultSlot, equipBlockReason, itemById, slotsFor } from '@/domain/bagView';
import { KEY_ITEM_LOCKED_REASON, UNKNOWN_QUEST } from '@/domain/keyPouch';
import type { Character } from '@/domain/character';
import type { Catalog, EquipSlot, ItemDef } from '@/domain/items';
import { itemKindLabel, rarityLabel, slotLabel, statLabel, weaponTypeLabel } from '@/domain/labels';
import { ItemIcon } from '@/ui/common/ItemIcon';
import { StatDeltas } from '@/ui/common/StatDeltas';

/**
 * `index` is the position of the stack in the snapshot's `inventory.stacks`. The server sends no
 * stack/instance id, so it is the only way to tell two stacks of the same item apart (fallback key,
 * selection only). Actions still address the item by `item`, as the server contract says.
 */
export type Selection =
  | { from: 'bag'; item: string; index: number }
  | { from: 'slot'; slot: EquipSlot }
  /** Key pouch entry: no slot, no index; only looked at. */
  | { from: 'key'; item: string };

interface Props {
  selection: Selection;
  character: Character;
  catalog: Catalog | undefined;
  offered: readonly ActionId[];
  busy: boolean;
  rejection: string | null;
  /** `key` selections: title of the quest the item belongs to. */
  questTitle?: string;
  onSubmit(draft: ActionDraft): void;
  onClose(): void;
}

const btn =
  'min-h-11 rounded border border-neutral-500 px-3 hover:bg-neutral-700 disabled:opacity-50';

function Bonus({ def }: { def: ItemDef }) {
  const entries = Object.entries(def.bonus ?? {}).filter(([, v]) => v !== 0);
  if (entries.length === 0) return null;
  return <p className="text-sm">{entries.map(([k, v]) => `${statLabel(k)} +${v}`).join(' · ')}</p>;
}

/** Detail of the picked bag stack or equipped slot with the actions the server currently offers. */
export function ItemDetail({
  selection,
  character,
  catalog,
  offered,
  busy,
  rejection,
  questTitle,
  onSubmit,
  onClose,
}: Props) {
  const [discarding, setDiscarding] = useState(false);
  const [countText, setCountText] = useState('1');
  const itemId =
    selection.from === 'slot' ? (character.equipment?.[selection.slot] ?? null) : selection.item;
  const def = itemById(catalog, itemId);
  const keyStack =
    selection.from === 'key' ? character.key_items?.find((s) => s.item === itemId) : undefined;
  const stack =
    selection.from === 'bag'
      ? character.inventory.stacks[selection.index]
      : (keyStack ?? character.inventory.stacks.find((s) => s.item === itemId));
  const can = (id: ActionId) => offered.includes(id) && !busy;
  const slots = selection.from === 'bag' ? slotsFor(def) : [];
  const target = slots.length > 0 ? defaultSlot(def, character) : null;
  const blocked = equipBlockReason(def, character.level);
  const count = Math.min(stack?.count ?? 1, Math.max(1, Math.trunc(Number(countText)) || 1));
  const name = def?.name ?? '알 수 없는 아이템';

  const equipButton = (slot: EquipSlot) => {
    const current = itemById(catalog, character.equipment?.[slot]);
    return (
      <button
        key={slot}
        type="button"
        disabled={!can('equip_item') || blocked !== null}
        onClick={() => onSubmit({ action_id: 'equip_item', target_id: itemId!, slot })}
        className={btn}
      >
        {slots.length > 1 ? `${slotLabel(slot)}에 ` : ''}
        {actionLabel('equip_item')}
        {current ? ` (${current.name} 교체)` : ''}
      </button>
    );
  };

  return (
    <section
      aria-label={`${name} 상세`}
      className="sticky bottom-0 z-10 flex max-h-[40dvh] flex-col gap-2 overflow-y-auto rounded border border-neutral-600 bg-neutral-800 p-2 shadow-[0_-6px_8px_-4px_rgba(0,0,0,0.6)]"
    >
      <header className="flex items-start justify-between gap-2">
        <h3 className="flex items-center gap-1 font-semibold">
          <ItemIcon def={def} />
          {name}
          {selection.from !== 'slot' && stack && stack.count > 1 && (
            <span className="text-neutral-400"> ×{stack.count}</span>
          )}
        </h3>
        <button type="button" onClick={onClose} className="min-h-11 px-2 text-neutral-400">
          닫기
        </button>
      </header>
      {def && (
        <p className="text-sm text-neutral-400">
          {itemKindLabel(def.kind)}
          {def.kind === 'equipment' && (
            <>
              {' · '}
              {rarityLabel(def.rarity)}
              {def.slot && ` · ${slotLabel(def.slot)}`}
              {def.weapon_type && ` · ${weaponTypeLabel(def.weapon_type)} 계열`}
              {def.required_level ? ` · Lv.${def.required_level}` : ''}
            </>
          )}
        </p>
      )}
      {def && <Bonus def={def} />}
      {def?.description && <p className="text-sm text-neutral-300">{def.description}</p>}
      {selection.from === 'key' && (
        <>
          <p className="text-sm text-amber-300">의뢰: {questTitle ?? UNKNOWN_QUEST}</p>
          <p className="text-xs text-neutral-400">{KEY_ITEM_LOCKED_REASON}</p>
        </>
      )}
      {target && (
        <>
          <StatDeltas
            deltas={compareBonus(def, itemById(catalog, character.equipment?.[target]) ?? null)}
          />
          {slots.length > 1 && <p className="text-xs text-neutral-400">{slotLabel(target)} 기준</p>}
          {blocked && <p className="text-sm text-amber-300">{blocked}</p>}
        </>
      )}
      <div className="flex flex-wrap gap-2">
        {selection.from === 'bag' && slots.length === 1 && equipButton(slots[0]!)}
        {selection.from === 'bag' && slots.length > 1 && slots.map(equipButton)}
        {selection.from === 'bag' && def?.usable && (
          <button
            type="button"
            disabled={!can('use_item')}
            onClick={() => onSubmit({ action_id: 'use_item', target_id: itemId! })}
            className={btn}
          >
            {actionLabel('use_item')}
          </button>
        )}
        {selection.from === 'slot' && (
          <button
            type="button"
            disabled={!can('unequip_item')}
            onClick={() => onSubmit({ action_id: 'unequip_item', slot: selection.slot })}
            className={btn}
          >
            {actionLabel('unequip_item')}
          </button>
        )}
        {selection.from === 'bag' && (
          <button
            type="button"
            disabled={!can('discard_item')}
            onClick={() => {
              setCountText('1');
              setDiscarding(true);
            }}
            className={btn}
          >
            {actionLabel('discard_item')}
          </button>
        )}
      </div>
      {busy && (
        <p role="status" className="text-xs text-neutral-400">
          처리 중…
        </p>
      )}
      {discarding && stack && (
        <div
          role="group"
          aria-label={`${name} 버리기 확인`}
          className="flex flex-wrap items-center gap-2"
        >
          <label className="flex items-center gap-1 text-sm">
            개수
            <input
              type="number"
              min={1}
              max={stack.count}
              value={countText}
              onChange={(e) => setCountText(e.target.value)}
              className="w-16 rounded border border-neutral-500 bg-neutral-900 px-1 py-2"
            />
          </label>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setDiscarding(false);
              onSubmit({ action_id: 'discard_item', target_id: itemId!, count });
            }}
            className={`${btn} border-red-400 text-red-200`}
          >
            {count}개 버리기 확인
          </button>
          <button type="button" onClick={() => setDiscarding(false)} className={btn}>
            취소
          </button>
        </div>
      )}
      {rejection && (
        <p role="alert" className="text-sm text-red-300">
          {rejection}
        </p>
      )}
    </section>
  );
}
