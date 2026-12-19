import { useEffect, useRef, type ReactNode } from 'react';
import { PendingNotice } from './PendingNotice';
import {
  rewardLines,
  type BattleEnd,
  type BattleResult as Result,
  type TamedInfo,
} from '@/domain/battle';
import type { Catalog } from '@/domain/items';
import { speciesName } from '@/domain/labels';
import { NOTABLE_LABEL, variantView, type UnitTraitDef } from '@/domain/variant';
import { PartyResult } from '@/ui/common/PartyResult';
import type { EntityId } from '@/domain/types';
import { RarityChip } from '@/ui/common/VariantInfo';

const percent = (ratio: number) => `${Math.round(ratio * 100)}%`;

const TITLE: Record<Result['type'], string> = {
  victory: '승리',
  defeat: '패배',
  fled: '도주 성공',
  draw: '무승부',
};

/** Shown when an enemy fled: the server pays them by damage dealt, and no drops or taming. */
export const FLED_REWARD_NOTE =
  '도주한 적 — 도주한 적은 준 피해만큼만 보상(경험치·골드)을 주고, 드롭·포획은 처치했을 때만 얻습니다.';

function Details({
  result,
  fledEnemies,
  inDungeon,
  catalog,
  splitByParty,
}: {
  result: Result;
  fledEnemies: boolean;
  inDungeon: boolean;
  catalog?: Catalog;
  /** Joint battle: my own share is listed in the party summary, so the totals are not repeated here. */
  splitByParty: boolean;
}) {
  switch (result.type) {
    case 'victory':
      return (
        <>
          {!splitByParty && (
            <ul>
              {rewardLines(result, catalog).map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          )}
          {fledEnemies && <p className="text-sm text-neutral-300">{FLED_REWARD_NOTE}</p>}
        </>
      );
    case 'defeat':
      return (
        <ul>
          <li>경험치 {percent(result.experience_loss_ratio)} 잃음 (레벨은 내려가지 않음)</li>
          <li>HP {percent(result.hp_recovery_ratio)} 회복 후 시작 거점으로 후송</li>
          <li>부상한 부대 유닛 {result.injured_units.length}</li>
        </ul>
      );
    case 'fled':
      return inDungeon ? (
        <p>보상 없이 전투에서 벗어났습니다. 던전의 같은 방에서 다시 맞서거나 물러날 수 있습니다.</p>
      ) : (
        <p>보상 없이 전투에서 벗어났습니다. 월드 위치는 그대로입니다.</p>
      );
    case 'draw':
      return (
        <p>
          틱 상한에 도달했고 승부가 나지 않았습니다. 보상은 없고{' '}
          {inDungeon ? '던전의 같은 방에서 다시 맞설 수 있습니다.' : '월드 위치는 그대로입니다.'}
        </p>
      );
  }
}

function Tamed({ tamed, traitDefs }: { tamed: TamedInfo[]; traitDefs?: UnitTraitDef[] }) {
  if (tamed.length === 0) return null;
  return (
    <section aria-label="포획한 몬스터">
      <h3 className="font-semibold">포획한 몬스터</h3>
      <ul className="flex flex-col gap-1">
        {tamed.map((t) => {
          const v = variantView(t.variant, traitDefs);
          const notable = v?.notable ? v : null;
          return (
            <li key={t.id} className="flex flex-col gap-0.5">
              <span>
                {t.species ? speciesName(t.species) : '몬스터'} (HP {t.hp}/{t.max_hp})
              </span>
              {notable && (
                <>
                  <p role="status" className="flex flex-wrap items-center gap-x-2 gap-y-1">
                    <span className="text-xs text-neutral-300">{NOTABLE_LABEL}를 포획했다!</span>
                    <RarityChip view={notable} />
                    {notable.title && <strong className="break-words">{notable.title}</strong>}
                  </p>
                  {notable.traits.length > 0 && (
                    <ul aria-label="특성" className="text-xs text-neutral-300">
                      {notable.traits.map((tr) => (
                        <li key={tr.id}>
                          <span className="font-semibold text-neutral-100">{tr.name}</span>{' '}
                          {tr.description}
                        </li>
                      ))}
                    </ul>
                  )}
                </>
              )}
            </li>
          );
        })}
      </ul>
    </section>
  );
}

interface Props {
  end: BattleEnd;
  /** An enemy was seen fleeing during this battle (from frames; the result has no flag). */
  fledEnemies?: boolean;
  /** The fight was a dungeon room: a flee or draw leaves the run on that room. */
  inDungeon?: boolean;
  /** Snapshot catalog: names the drops. */
  catalog?: Catalog;
  onDismiss: () => void;
  /** Joint battle: the viewing character and the name of any member by character id. */
  me?: EntityId;
  nameOf?: (character: EntityId) => string;
  /** Extra sections the server confirmed after the fight (monster growth). */
  children?: ReactNode;
}

/** What the server confirmed at the end. Nothing here is computed on the client. */
export function BattleResult({
  end,
  fledEnemies = false,
  inDungeon = false,
  catalog,
  onDismiss,
  me,
  nameOf = () => '동료',
  children,
}: Props) {
  const button = useRef<HTMLButtonElement>(null);
  useEffect(() => button.current?.focus(), []);
  return (
    <section
      role="dialog"
      aria-modal="true"
      aria-labelledby="battle-result-title"
      className="flex max-h-full w-full max-w-sm flex-col gap-3 overflow-y-auto rounded-lg border border-neutral-500 bg-neutral-900 p-4 shadow-xl"
    >
      <h2 id="battle-result-title" className="text-xl font-bold">
        {TITLE[end.result.type]}
      </h2>
      <Details
        result={end.result}
        fledEnemies={fledEnemies}
        inDungeon={inDungeon}
        catalog={catalog}
        splitByParty={!!end.party}
      />
      {end.party && (
        <PartyResult
          party={end.party}
          me={me}
          nameOf={nameOf}
          victory={end.result.type === 'victory'}
          catalog={catalog}
        />
      )}
      <Tamed tamed={end.tamed} traitDefs={catalog?.unit_traits} />
      {children}
      {end.tamed.length > 0 && <PendingNotice />}
      <button
        ref={button}
        type="button"
        onClick={onDismiss}
        className="min-h-11 rounded border border-neutral-400 bg-neutral-800 px-4 hover:bg-neutral-700"
      >
        확인
      </button>
    </section>
  );
}
