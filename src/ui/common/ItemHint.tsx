import {
  useCallback,
  useEffect,
  useId,
  useLayoutEffect,
  useRef,
  useState,
  type HTMLAttributes,
  type KeyboardEvent,
  type MouseEvent,
  type PointerEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import type { ItemDef } from '@/domain/items';
import { itemKindLabel, rarityLabel, slotLabel, statLabel, weaponTypeLabel } from '@/domain/labels';
import { sellPrice } from '@/domain/shopView';
import { Gold } from '@/ui/common/Gold';
import { ItemIcon } from '@/ui/common/ItemIcon';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

export interface ItemHintInfo {
  def: ItemDef | undefined;
  /** Stack size shown on the card. */
  count?: number;
  /** Shop buy price, when the card is opened from a buy row. */
  price?: number;
}

const HOVER_MS = 250;
const LONG_PRESS_MS = 450;
const MOVE_SLOP = 10;
const GAP = 8;
const MARGIN = 8;

type Bind = Pick<
  HTMLAttributes<HTMLElement>,
  | 'onPointerEnter'
  | 'onPointerLeave'
  | 'onPointerDown'
  | 'onPointerMove'
  | 'onPointerUp'
  | 'onPointerCancel'
  | 'onClickCapture'
  | 'onContextMenu'
  | 'onFocus'
  | 'onBlur'
  | 'aria-describedby'
>;

/** Detail card body: name, icon, kind/slot, bonuses, prices, description, quantity. Display only. */
function CardBody({ def, count, price }: ItemHintInfo) {
  const rate = useSnapshot().data?.shop?.sell_rate;
  if (!def) return <p className="text-sm text-neutral-300">알 수 없는 아이템</p>;
  const bonus = Object.entries(def.bonus ?? {}).filter(([, v]) => v !== 0);
  return (
    <div className="flex flex-col gap-1 text-sm">
      <p className="flex items-center gap-2 font-semibold">
        <ItemIcon def={def} className="scale-125" />
        <span className="min-w-0 break-words">{def.name}</span>
        {count !== undefined && count > 1 && (
          <span className="ml-auto tabular-nums text-neutral-400">×{count}</span>
        )}
      </p>
      <p className="text-xs text-neutral-400">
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
        {def.usable && ' · 사용 가능'}
      </p>
      {bonus.length > 0 && (
        <p>{bonus.map(([k, v]) => `${statLabel(k)} ${v > 0 ? '+' : ''}${v}`).join(' · ')}</p>
      )}
      {def.description && <p className="text-neutral-300">{def.description}</p>}
      <p className="flex flex-wrap gap-x-3 text-xs text-neutral-300">
        {price !== undefined && (
          <span className="inline-flex items-center gap-1">
            가격 <Gold amount={price} small />
          </span>
        )}
        <span className="inline-flex items-center gap-1">
          기준가 <Gold amount={def.value} small />
        </span>
        {rate !== undefined && (
          <span className="inline-flex items-center gap-1">
            판매가 <Gold amount={sellPrice(def, 1, rate)} small />
          </span>
        )}
      </p>
    </div>
  );
}

function Card({
  id,
  anchor,
  above,
  info,
}: {
  id: string;
  anchor: DOMRect;
  above: boolean;
  info: ItemHintInfo;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const [pos, setPos] = useState<{ left: number; top: number } | null>(null);
  // Measured after render so the card stays inside the viewport and flips when it does not fit.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const { width, height } = el.getBoundingClientRect();
    const vw = window.innerWidth;
    const vh = window.innerHeight;
    const left = Math.min(
      Math.max(MARGIN, anchor.left + anchor.width / 2 - width / 2),
      Math.max(MARGIN, vw - width - MARGIN),
    );
    const roomAbove = anchor.top - GAP - MARGIN >= height;
    const roomBelow = vh - anchor.bottom - GAP - MARGIN >= height;
    const placeAbove = above ? roomAbove || !roomBelow : !roomBelow && roomAbove;
    const top = placeAbove
      ? Math.max(MARGIN, anchor.top - GAP - height)
      : Math.min(anchor.bottom + GAP, Math.max(MARGIN, vh - height - MARGIN));
    setPos({ left, top });
  }, [anchor, above, info]);
  return createPortal(
    <div
      ref={ref}
      id={id}
      role="tooltip"
      // pointer-events-none: the card never swallows a click meant for a button under it.
      className="pointer-events-none fixed z-[60] w-64 max-w-[calc(100vw-1rem)] rounded border border-neutral-500 bg-neutral-900 p-3 text-neutral-100 shadow-xl"
      style={{ left: pos?.left ?? 0, top: pos?.top ?? 0, visibility: pos ? 'visible' : 'hidden' }}
    >
      <CardBody {...info} />
    </div>,
    document.body,
  );
}

/**
 * Shared item detail card (CLT-108). `bind` goes on the element that stands for the item: mouse hover
 * (after a short delay), keyboard focus, or a touch long-press opens `card`; scroll, Esc, a tap
 * elsewhere or leaving closes it. A long-press swallows the click that follows it, so it never
 * triggers the element's own action. With `toggle`, `onClick` also opens/closes it (icon tap).
 */
export function useItemHint(info: ItemHintInfo, opts: { toggle?: boolean } = {}) {
  const id = useId();
  const [open, setOpen] = useState<{ rect: DOMRect; touch: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const pressed = useRef(false);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const lastTouch = useRef(false);
  const anchorEl = useRef<HTMLElement | null>(null);

  const clear = () => clearTimeout(timer.current);
  const close = useCallback(() => {
    clear();
    setOpen(null);
  }, []);
  const show = (el: HTMLElement, touch: boolean) => {
    anchorEl.current = el;
    setOpen({ rect: el.getBoundingClientRect(), touch });
  };
  const later = (el: HTMLElement, ms: number, touch: boolean) => {
    clear();
    timer.current = setTimeout(() => show(el, touch), ms);
  };

  useEffect(() => {
    if (!open) return;
    const onKey = (e: globalThis.KeyboardEvent) => e.key === 'Escape' && close();
    const onDown = (e: globalThis.PointerEvent) => {
      if (!anchorEl.current?.contains(e.target as Node)) close();
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('pointerdown', onDown, true);
    window.addEventListener('scroll', close, true);
    window.addEventListener('resize', close);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('pointerdown', onDown, true);
      window.removeEventListener('scroll', close, true);
      window.removeEventListener('resize', close);
    };
  }, [open, close]);
  useEffect(() => clear, []);

  const bind: Bind = {
    'aria-describedby': open ? id : undefined,
    onPointerEnter: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') later(e.currentTarget, HOVER_MS, false);
    },
    onPointerLeave: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') close();
    },
    onPointerDown: (e: PointerEvent<HTMLElement>) => {
      if (e.pointerType === 'mouse') {
        close(); // a click is an action, not a lookup
        return;
      }
      lastTouch.current = true;
      pressed.current = false;
      origin.current = { x: e.clientX, y: e.clientY };
      const el = e.currentTarget;
      clear();
      timer.current = setTimeout(() => {
        pressed.current = true;
        show(el, true);
      }, LONG_PRESS_MS);
    },
    onPointerMove: (e: PointerEvent<HTMLElement>) => {
      const o = origin.current;
      if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > MOVE_SLOP && !pressed.current)
        clear();
    },
    onPointerUp: () => {
      if (!pressed.current) clear();
    },
    onPointerCancel: () => {
      clear();
      pressed.current = false;
    },
    onClickCapture: (e: MouseEvent<HTMLElement>) => {
      if (pressed.current) {
        pressed.current = false;
        e.preventDefault();
        e.stopPropagation();
        return;
      }
      if (opts.toggle) {
        e.stopPropagation();
        if (open) close();
        else show(e.currentTarget, lastTouch.current);
      }
    },
    onContextMenu: (e: MouseEvent<HTMLElement>) => {
      if (lastTouch.current) e.preventDefault(); // Android shows its menu on long-press
    },
    onFocus: (e) => {
      try {
        if (e.currentTarget.matches(':focus-visible')) show(e.currentTarget, false);
      } catch {
        /* selector unsupported: skip keyboard card */
      }
    },
    onBlur: close,
  };

  const card = open ? <Card id={id} anchor={open.rect} above={open.touch} info={info} /> : null;
  return { bind, card };
}

/**
 * Wraps an item's icon/name inside a row. Tapping it (phone) or hovering it (desktop) opens the card;
 * buttons next to it in the row are unaffected. `plain`: hover/long-press only, no button role (for use
 * inside another button).
 */
export function ItemHint({
  def,
  count,
  price,
  className,
  children,
  plain = false,
}: ItemHintInfo & { className?: string; children: ReactNode; plain?: boolean }) {
  const { bind, card } = useItemHint({ def, count, price }, { toggle: !plain });
  const onKeyDown = (e: KeyboardEvent<HTMLElement>) => {
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.currentTarget.click();
    }
  };
  return (
    <>
      <span
        {...bind}
        {...(plain
          ? {}
          : {
              role: 'button',
              tabIndex: 0,
              'aria-label': `${def?.name ?? '아이템'} 상세 보기`,
              onKeyDown,
            })}
        className={`inline-flex min-h-8 cursor-help items-center gap-1 select-none [-webkit-touch-callout:none] ${className ?? ''}`}
      >
        {children}
      </span>
      {card}
    </>
  );
}
