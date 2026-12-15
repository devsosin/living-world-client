import { useEffect, useRef, useState } from 'react';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { WorldEvent } from '@/domain/events';
import type { ActionDraft } from '@/domain/actions';
import { itemName } from '@/domain/labels';
import { tradeSummaryText } from '@/domain/logGroups';
import { bulkPreview, buyRows, ratePercent, sellRows } from '@/domain/shopView';
import { useEventLog } from '@/ui/hooks/useEventLog';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { ItemIcon } from '@/ui/common/ItemIcon';
import { ItemHint } from '@/ui/common/ItemHint';
import { StatDeltas } from '@/ui/common/StatDeltas';
import { Food } from '@/ui/common/Food';
import { Gold } from '@/ui/common/Gold';

type Tab = 'buy' | 'sell';
/** What waits for the player's "확인": one trade, described in the question. */
interface Pending {
  draft: ActionDraft;
  question: string;
}

const btn =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';
const MAX_COUNT = 99;
const BULK = '#bulk';
const TOAST_MS = 3000;

/** Toast for the trade the server just confirmed; it fades after a few seconds, the history keeps it. */
function TradeToast({ event }: { event: Extract<WorldEvent, { kind: 'shop_traded' }> }) {
  const [shown, setShown] = useState(true);
  useEffect(() => {
    const id = setTimeout(() => setShown(false), TOAST_MS);
    return () => clearTimeout(id);
  }, []);
  if (!shown) return null;
  const gold = event.payload.gold_change;
  return (
    <p
      role="status"
      className="pointer-events-none fixed top-3 left-1/2 z-40 max-w-[calc(100vw-1.5rem)] -translate-x-1/2 rounded border border-emerald-400 bg-neutral-900 px-3 py-2 text-sm text-emerald-300 shadow-lg"
    >
      {event.text} ({gold > 0 ? '+' : ''}
      {gold} G)
    </p>
  );
}

/**
 * Inline sell confirm (CLT-105): the normal button, or 취소 + 확인 in the same cell. The cell keeps one
 * width and height in both states so the row does not jump.
 */
function ConfirmToggle(props: {
  label: string;
  confirmLabel: string;
  asking: boolean;
  disabled: boolean;
  onAsk: () => void;
  onCancel: () => void;
  onConfirm: () => void;
  className: string;
}) {
  const { label, confirmLabel, asking, disabled, className } = props;
  return (
    <div className={`flex shrink-0 gap-1 ${className}`}>
      {asking ? (
        <>
          <button
            type="button"
            onClick={props.onCancel}
            className={`${btn} shrink-0 px-2 text-xs whitespace-nowrap`}
          >
            취소
          </button>
          <button
            type="button"
            disabled={disabled}
            onClick={props.onConfirm}
            className={`${btn} min-w-0 flex-1 border-amber-300 px-1 text-xs whitespace-nowrap text-amber-200`}
          >
            {confirmLabel}
          </button>
        </>
      ) : (
        <button type="button" disabled={disabled} onClick={props.onAsk} className={`${btn} w-full`}>
          {label}
        </button>
      )}
    </div>
  );
}

/**
 * 상점 시트 (design/23): 구매/판매 탭, 가격·보유량, 착용 비교, 재료 전부 팔기. Every trade is a server action
 * behind a confirm step; gold and bag change only when the next snapshot confirms (no optimistic update).
 * Phone: bottom sheet; desktop: floating card at the bottom-left.
 */
export function ShopSheet() {
  const { data } = useSnapshot();
  const open = useUiStore((s) => s.shopOpen);
  // Mounted per opening, so the confirm step and the trade baseline start fresh each time.
  return open && data?.shop ? <ShopBody data={data} /> : null;
}

function ShopBody({ data }: { data: WorldSnapshot }) {
  const setOpen = useUiStore((s) => s.setShopOpen);
  const { submit, pending, rejection } = useGuardedSubmit();
  const log = useEventLog();
  const [tab, setTab] = useState<Tab>('buy');
  const [qty, setQty] = useState(1);
  const [ask, setAsk] = useState<Pending | null>(null);
  // Which sell row (item id, or BULK) shows 취소/확인; one at a time.
  const [sellAsk, setSellAsk] = useState<string | null>(null);
  const [openedAt] = useState(data.seq);
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => closeRef.current?.focus(), []);
  const shop = data.shop;
  if (!shop) return null;

  const { character, available_actions: offered } = data;
  const rate = ratePercent(shop.sell_rate);
  const bulk = bulkPreview(data);
  const trades = log.filter(
    (e): e is Extract<WorldEvent, { kind: 'shop_traded' }> =>
      e.kind === 'shop_traded' && e.seq > openedAt,
  );
  const lastTrade = trades.at(-1);
  const close = () => setOpen(false);
  const sellNow = (draft: ActionDraft) => submit(draft, () => setSellAsk(null));
  const send = () => {
    if (ask) submit(ask.draft, () => setAsk(null));
  };
  const count = Math.min(MAX_COUNT, Math.max(1, qty));

  return (
    <>
      <div aria-hidden className="fixed inset-0 z-20 bg-black/50" onClick={close} />
      {lastTrade && <TradeToast key={lastTrade.seq} event={lastTrade} />}
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="shop-title"
        onKeyDown={(e) => e.key === 'Escape' && close()}
        className="fixed inset-x-0 bottom-0 z-30 flex max-h-[85dvh] flex-col gap-3 overflow-y-auto rounded-t-xl border border-neutral-600 bg-neutral-900 p-4 shadow-xl lg:inset-x-auto lg:bottom-4 lg:left-4 lg:w-[26rem] lg:rounded-xl"
      >
        <div className="flex items-center gap-2">
          <h2 id="shop-title" className="flex-1 text-base font-semibold">
            상점
          </h2>
          <span aria-label="보유 골드" className="tabular-nums text-amber-200">
            <Gold amount={character.gold} />
          </span>
          <span aria-label="보유 식량" className="tabular-nums text-amber-200">
            <Food amount={character.food} />
          </span>
          <button ref={closeRef} type="button" onClick={close} className={btn}>
            닫기
          </button>
        </div>
        <div role="group" aria-label="거래 종류" className="flex gap-2">
          {(['buy', 'sell'] as const).map((t) => (
            <button
              key={t}
              type="button"
              aria-pressed={tab === t}
              onClick={() => {
                setTab(t);
                setAsk(null);
                setSellAsk(null);
              }}
              className={`min-h-11 flex-1 rounded border px-3 text-sm ${tab === t ? 'border-amber-300 bg-amber-300/10 text-amber-200' : 'border-neutral-600'}`}
            >
              {t === 'buy' ? '구매' : '판매'}
            </button>
          ))}
        </div>
        {trades.length > 0 && (
          <details className="rounded border border-neutral-700 text-sm">
            <summary className="min-h-11 cursor-pointer px-2 py-2.5">
              이번 방문 거래 {trades.length}건 ·{' '}
              <span className="tabular-nums">
                {tradeSummaryText(trades).replace('상점 거래: ', '')}
              </span>
            </summary>
            <ul aria-label="이번 방문 거래 내역" className="max-h-40 overflow-y-auto px-2 pb-2">
              {trades
                .map((e) => (
                  <li key={e.seq} className="flex justify-between gap-2 py-0.5 text-xs">
                    <span>{e.text}</span>
                    <span
                      className={`shrink-0 tabular-nums ${e.payload.gold_change > 0 ? 'text-emerald-300' : 'text-amber-200'}`}
                    >
                      {e.payload.gold_change > 0 ? '+' : ''}
                      {e.payload.gold_change} G
                    </span>
                  </li>
                ))
                .reverse()}
            </ul>
          </details>
        )}
        <label className="flex items-center gap-2 text-sm">
          수량
          <input
            type="number"
            min={1}
            max={MAX_COUNT}
            value={qty}
            onChange={(e) => {
              setQty(Math.trunc(Number(e.target.value)) || 1);
              setAsk(null);
              setSellAsk(null);
            }}
            className="min-h-11 w-20 rounded border border-neutral-600 bg-neutral-950 px-2 tabular-nums"
          />
        </label>
        {tab === 'buy' ? (
          <ul aria-label="구매 목록" className="flex flex-col gap-2">
            {buyRows(data).map((r) => {
              const total = r.price * count;
              const name = r.def?.name ?? itemName(r.item);
              return (
                <li
                  key={r.item}
                  className="flex flex-col gap-1 rounded border border-neutral-700 p-2"
                >
                  <div className="flex items-center gap-2">
                    <ItemHint def={r.def} price={r.price} className="min-w-0 flex-1">
                      <ItemIcon def={r.def} />
                      <span className="truncate">{name}</span>
                    </ItemHint>
                    <Gold amount={r.price} small className="tabular-nums text-sm" />
                    <button
                      type="button"
                      disabled={pending || !offered.includes('buy_item') || character.gold < total}
                      onClick={() =>
                        setAsk({
                          draft: { action_id: 'buy_item', target_id: r.item, count },
                          question: `${name} ${count}개를 ${total} G에 살까요?`,
                        })
                      }
                      className={btn}
                    >
                      구매
                    </button>
                  </div>
                  {r.deltas.length > 0 && <StatDeltas deltas={r.deltas} />}
                  {character.gold < total && (
                    <p className="text-xs text-red-300">골드가 모자랍니다 ({total} G 필요)</p>
                  )}
                </li>
              );
            })}
          </ul>
        ) : (
          <>
            <p className="text-sm text-neutral-300">
              매입 비율 <strong className="tabular-nums">{rate}</strong> (기준가 기준)
            </p>
            {offered.includes('sell_bulk') && (
              <ConfirmToggle
                label={`재료 전부 팔기 (약 ${bulk.total} G)`}
                confirmLabel="확인"
                asking={sellAsk === BULK}
                disabled={pending}
                onAsk={() => setSellAsk(BULK)}
                onCancel={() => setSellAsk(null)}
                onConfirm={() => sellNow({ action_id: 'sell_bulk', filter: 'materials' })}
                className="w-full"
              />
            )}
            <ul aria-label="판매 목록" className="flex flex-col gap-2">
              {sellRows(data).length === 0 && (
                <li className="text-sm text-neutral-400">가방이 비어 있습니다.</li>
              )}
              {sellRows(data).map((r, i) => {
                const n = Math.min(count, r.count);
                const name = r.def?.name ?? itemName(r.item);
                return (
                  <li
                    key={`${i}:${r.item}`}
                    className="flex items-center gap-2 rounded border border-neutral-700 p-2"
                  >
                    <ItemHint def={r.def} count={r.count} className="min-w-0 flex-1">
                      <ItemIcon def={r.def} />
                      <span className="truncate">
                        {name} <span className="tabular-nums text-neutral-400">×{r.count}</span>
                      </span>
                    </ItemHint>
                    <Gold amount={r.unit} small className="tabular-nums text-sm" />
                    <ConfirmToggle
                      label="판매"
                      confirmLabel="확인"
                      asking={sellAsk === `${i}:${r.item}`}
                      disabled={pending || !offered.includes('sell_item')}
                      onAsk={() => setSellAsk(`${i}:${r.item}`)}
                      onCancel={() => setSellAsk(null)}
                      onConfirm={() =>
                        sellNow({ action_id: 'sell_item', target_id: r.item, count: n })
                      }
                      className="w-28"
                    />
                  </li>
                );
              })}
            </ul>
          </>
        )}
        {ask && (
          <div
            role="alertdialog"
            aria-label="거래 확인"
            className="flex flex-col gap-2 rounded border border-amber-300/70 bg-amber-900/20 p-3 text-sm"
          >
            <p>{ask.question}</p>
            <div className="flex gap-2">
              <button type="button" disabled={pending} onClick={send} className={`${btn} flex-1`}>
                확인
              </button>
              <button type="button" onClick={() => setAsk(null)} className={btn}>
                취소
              </button>
            </div>
          </div>
        )}
        {pending && (
          <p role="status" className="text-sm text-neutral-400">
            서버 확인을 기다리는 중…
          </p>
        )}
        {rejection && (
          <p role="alert" className="text-sm text-red-400">
            {rejection}
          </p>
        )}
      </div>
    </>
  );
}
