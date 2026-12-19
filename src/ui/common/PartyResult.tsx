import { contributionRows, myRewardLines, OUTCOME_LABEL, type PartyEnd } from '@/domain/battle';
import type { Catalog } from '@/domain/items';
import { formatCount } from '@/domain/numberFormat';
import type { EntityId } from '@/domain/types';
import { Meter } from '@/ui/common/Meter';

interface Props {
  party: PartyEnd;
  me: EntityId | undefined;
  nameOf: (character: EntityId) => string;
  /** The fight was won: a member without a share is told why. */
  victory: boolean;
  catalog?: Catalog;
  /** Heading level the host uses (the result dialog is an h2, a sheet starts at h2 too). */
  className?: string;
}

/**
 * A joint battle's party summary (D-189): my own reward, how many heads the experience was split
 * among, and each member's damage dealt/taken as bars. Contributions are shown only; the server
 * decides the shares, so nothing here is computed beyond bar widths.
 */
export function PartyResult({ party, me, nameOf, victory, catalog, className }: Props) {
  const rows = contributionRows(party, me, nameOf, catalog);
  const reward = myRewardLines(party, catalog);
  const mine = rows.find((r) => r.mine);
  return (
    <section aria-label="파티 결과" className={`flex flex-col gap-2 ${className ?? ''}`}>
      <h3 className="font-semibold">파티 결과</h3>
      {victory &&
        (reward.length > 0 ? (
          <div aria-label="내 몫">
            <p className="text-xs text-neutral-300">
              내 몫 (경험치는 {party.sharers}명 몫으로 나눔)
            </p>
            <ul>
              {reward.map((l) => (
                <li key={l}>{l}</li>
              ))}
            </ul>
          </div>
        ) : (
          <p role="status" className="text-sm text-amber-200">
            {mine && !mine.participated
              ? '참가 조건(전투 시간의 일부 이상, 피해를 주거나 받음)을 채우지 못해 받은 몫이 없습니다.'
              : '받은 몫이 없습니다.'}
          </p>
        ))}
      <ul aria-label="기여도" className="flex flex-col gap-1.5">
        {rows.map((r) => (
          <li
            key={r.character}
            data-testid={`contribution-${r.character}`}
            className={`flex flex-col gap-0.5 rounded border px-2 py-1 ${
              r.mine ? 'border-amber-300' : 'border-neutral-700'
            }`}
          >
            <p className="flex items-baseline gap-2 text-sm">
              <strong className="min-w-0 flex-1 truncate">
                {r.mine ? `${r.name} (나)` : r.name}
              </strong>
              {r.outcome && (
                <span
                  data-testid={`outcome-${r.character}`}
                  className={`shrink-0 text-xs font-semibold ${r.outcome === 'won' ? 'text-emerald-300' : r.outcome === 'fell' ? 'text-rose-300' : 'text-neutral-200'}`}
                >
                  {OUTCOME_LABEL[r.outcome]}
                </span>
              )}
              <span
                className={`shrink-0 text-xs ${r.participated ? 'text-neutral-300' : 'text-amber-200'}`}
              >
                {r.participated ? '참가' : '미참가 · 몫 없음'}
              </span>
            </p>
            {r.rewardLines.length > 0 && (
              <p data-testid={`reward-${r.character}`} className="text-xs text-neutral-300">
                {r.rewardLines.join(' · ')}
              </p>
            )}
            <Meter
              label="피해"
              meterLabel={`${r.name} 준 피해`}
              value={r.dealt}
              max={r.maxDealt}
              barClass="bg-amber-400"
              display={formatCount(r.dealt)}
            />
            <Meter
              label="피격"
              meterLabel={`${r.name} 받은 피해`}
              value={r.taken}
              max={r.maxTaken}
              barClass="bg-sky-400"
              display={formatCount(r.taken)}
            />
          </li>
        ))}
      </ul>
      <p className="text-xs text-neutral-400">기여도는 보여 주기만 하고 보상을 정하지 않습니다.</p>
    </section>
  );
}
