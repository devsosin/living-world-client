import { useEffect, useRef, useState } from 'react';
import type { WorldSnapshot } from '@/domain/snapshot';
import { oddsText } from '@/domain/jobView';
import { candidateRows } from '@/domain/tavernView';
import { HireReveal } from './HireReveal';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { Gold } from '@/ui/common/Gold';

const btn =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * 주점 시트 (design/24): mercenary candidates with stats, daily wage, signing fee and required level.
 * A candidate the server marks `blocked` gets a disabled button and the reason in Korean; the client
 * never works that out itself. Hiring changes gold and the army only when the next snapshot confirms it.
 * Rarity and job are hidden before hiring (gacha feel): only the overall odds table is shown, and a hire
 * ends in a reveal of the new unit's rarity and job. Phone: bottom sheet; desktop: floating card at the bottom-left (like the shop).
 */
export function TavernSheet() {
  const { data } = useSnapshot();
  const open = useUiStore((s) => s.tavernOpen);
  return open && data?.tavern ? <TavernBody data={data} /> : null;
}

export function TavernBody({ data }: { data: WorldSnapshot }) {
  const setOpen = useUiStore((s) => s.setTavernOpen);
  const { submit, pending, rejection } = useGuardedSubmit();
  const closeRef = useRef<HTMLButtonElement>(null);
  // Army ids at the moment of the last hire press; the unit the next snapshot adds is the one to reveal.
  const [before, setBefore] = useState<number[] | null>(null);
  useEffect(() => closeRef.current?.focus(), []);
  const tavern = data.tavern;
  if (!tavern) return null;
  const rows = candidateRows(tavern);
  const close = () => setOpen(false);
  const { slots_cap: cap, units, upkeep_preview: upkeep } = data.army;
  const fresh = before ? units.find((u) => !before.includes(u.id)) : undefined;
  const odds = tavern.rarity_odds ?? [];
  return (
    <>
      <div aria-hidden className="fixed inset-0 z-20 bg-black/50" onClick={close} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="tavern-title"
        onKeyDown={(e) => e.key === 'Escape' && close()}
        className="fixed inset-x-0 bottom-0 z-30 flex max-h-[85dvh] flex-col gap-3 overflow-y-auto rounded-t-xl border border-neutral-600 bg-neutral-900 p-4 shadow-xl lg:inset-x-auto lg:bottom-4 lg:left-4 lg:w-[26rem] lg:rounded-xl"
      >
        <div className="flex items-center gap-2">
          <h2 id="tavern-title" className="flex-1 text-base font-semibold">
            주점
          </h2>
          <span aria-label="보유 골드" className="tabular-nums text-amber-200">
            <Gold amount={data.character.gold} />
          </span>
          <button ref={closeRef} type="button" onClick={close} className={btn}>
            닫기
          </button>
        </div>
        <p className="text-sm text-neutral-300">
          지휘 슬롯 <span className="tabular-nums">{units.length}</span>
          {cap !== undefined && <span className="tabular-nums">/{cap}</span>}
          {upkeep && (
            <>
              {' '}
              · 지금 일급 합계 <span className="tabular-nums">{upkeep.wage_total} G</span>
            </>
          )}
        </p>
        {fresh && <HireReveal unit={fresh} onClose={() => setBefore(null)} />}
        {odds.length > 0 && (
          <section aria-label="희귀도 확률" className="text-xs text-neutral-300">
            <p className="mb-1 text-neutral-400">
              고용하기 전에는 희귀도와 직업을 알 수 없어요. 고용하면 알려 줘요.
            </p>
            <ul className="flex flex-wrap gap-x-3 gap-y-1 tabular-nums">
              {odds.map((o) => (
                <li key={o.rarity}>{oddsText(o)}</li>
              ))}
            </ul>
          </section>
        )}
        {rows.length === 0 ? (
          <p className="text-sm text-neutral-400">지금 모집 중인 용병이 없어요.</p>
        ) : (
          <ul aria-label="용병 후보" className="flex flex-col gap-2">
            {rows.map((c) => (
              <li
                key={c.id}
                className="flex flex-col gap-1 rounded border border-neutral-700 p-2 text-sm"
              >
                <div className="flex items-center gap-2">
                  <span className="flex-1 font-semibold">{c.name}</span>
                  <span className="text-neutral-400">필요 레벨 {c.required_level}</span>
                </div>
                <p className="text-xs text-neutral-300 tabular-nums">
                  HP {c.stats.max_hp} · 공격 {c.stats.attack} · 방어 {c.stats.defense} · 명중{' '}
                  {c.stats.accuracy} · 회피 {c.stats.evasion}
                </p>
                <div className="flex items-center gap-2">
                  <span className="flex-1 text-xs text-neutral-300">
                    계약금 <Gold amount={c.signing_fee} small className="tabular-nums" /> · 일급{' '}
                    <Gold amount={c.wage} small className="tabular-nums" />
                  </span>
                  <button
                    type="button"
                    disabled={pending || c.reason !== null}
                    aria-describedby={c.reason ? `tavern-${c.id}-reason` : undefined}
                    onClick={() => {
                      setBefore(units.map((u) => u.id));
                      submit({ action_id: 'recruit_mercenary', target_id: c.id });
                    }}
                    className={btn}
                  >
                    고용<span className="sr-only"> {c.name}</span>
                  </button>
                </div>
                {c.reason && (
                  <p id={`tavern-${c.id}-reason`} className="text-xs text-red-300">
                    {c.reason}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-neutral-400">
          계약금은 한 번만 내고, 일급은 정산 때마다 나가요. 해고하면 돌려받지 못해요. 해고는 부대
          탭에서 할 수 있어요.
        </p>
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
