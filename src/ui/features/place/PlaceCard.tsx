import { useState } from 'react';
import { placeCardView } from '@/domain/placeCard';
import { useGameSeconds } from '@/ui/hooks/useGameSeconds';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { DungeonEntryConfirm } from './DungeonEntryConfirm';

const button =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * Place card above the play log while the character stands (CLT-99): name of place, [쉬기], [상점], [던전 입장]. A button shows only while the server offers its action; the
 * server's refusal appears inside the card. Movement is not here: it is all on the map (owner decision 2026-12-17). Folds to the title row to leave room for the log.
 */
export function PlaceCard({ className }: { className?: string }) {
  const { data, dataUpdatedAt } = useSnapshot();
  const [entering, setEntering] = useState<string | null>(null);
  const now = useGameSeconds(
    data?.clock ?? { game_time_seconds: 0, time_scale: 1, server_time_ms: 0 },
    dataUpdatedAt,
    !!data?.dungeon_entrances?.some((e) => e.cooldown_until_seconds !== undefined),
  );
  const { submit, pending, rejection } = useGuardedSubmit();
  const folded = useUiStore((s) => s.placeCardFolded);
  const setFolded = useUiStore((s) => s.setPlaceCardFolded);
  const setShopOpen = useUiStore((s) => s.setShopOpen);
  const setTavernOpen = useUiStore((s) => s.setTavernOpen);
  const view = data ? placeCardView(data) : null;
  if (!view) return null;
  const entrance = view?.dungeons.find((d) => d.dungeon_id === entering);
  // 허수아비 공격 (auto training): the server marks it with `special_actions[].kind = "training"` at the training ground.
  // Older snapshots without the marker fall back to `available_actions` / `auto_training`.
  const marks = (data?.special_actions ?? []).filter((a) => a.kind === 'training');
  const offered = data?.available_actions ?? [];
  const auto =
    marks.length > 0
      ? marks.some((a) => a.action_id === 'stop_training')
      : data?.character.auto_training !== undefined;
  const canDummy =
    marks.length > 0 ||
    auto ||
    offered.includes('start_training') ||
    offered.includes('stop_training');
  const hasButtons =
    canDummy ||
    view.canRest ||
    view.canShop ||
    view.canTavern ||
    view.npcs.length > 0 ||
    view.dungeons.length > 0;
  return (
    <section
      aria-label="장소"
      className={`shrink-0 border-b border-neutral-700 bg-neutral-900 px-3 py-2 text-sm ${className ?? ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="font-semibold">{view.title}</h3>
        {hasButtons && (
          <button
            type="button"
            aria-expanded={!folded}
            aria-label={folded ? '장소 카드 펼치기' : '장소 카드 접기'}
            onClick={() => setFolded(!folded)}
            className="min-h-11 min-w-11 rounded text-neutral-400 hover:bg-neutral-800"
          >
            {folded ? '▾' : '▴'}
          </button>
        )}
      </div>
      {!folded && hasButtons && (
        <div className="flex flex-wrap gap-2">
          {view.canRest && (
            <button
              type="button"
              disabled={pending}
              onClick={() => submit({ action_id: 'rest' })}
              className={button}
            >
              쉬기
            </button>
          )}
          {view.canShop && (
            <button
              type="button"
              onClick={() => setShopOpen(true)}
              className={`${button} border-amber-300/70 font-semibold`}
            >
              상점
            </button>
          )}
          {view.canTavern && (
            <button
              type="button"
              onClick={() => setTavernOpen(true)}
              className={`${button} border-amber-300/70 font-semibold`}
            >
              주점
            </button>
          )}
          {canDummy && (
            <button
              type="button"
              aria-pressed={auto}
              disabled={pending}
              onClick={() => submit({ action_id: auto ? 'stop_training' : 'start_training' })}
              className={`${button} border-amber-300/70 font-semibold`}
            >
              {auto ? '허수아비 공격 멈추기' : '허수아비 공격'}
            </button>
          )}
          {view.npcs.map((n) => (
            <button
              key={n.npc_id}
              type="button"
              disabled={pending}
              onClick={() => submit({ action_id: 'talk_npc', target_id: n.npc_id })}
              className={button}
            >
              대화<span className="text-neutral-400"> · {n.name}</span>
            </button>
          ))}
          {view.dungeons.map((d) => (
            <button
              key={d.dungeon_id}
              type="button"
              disabled={pending}
              onClick={() => setEntering(d.dungeon_id)}
              className={button}
            >
              던전 입장<span className="sr-only"> {d.name}</span>
              {view.dungeons.length > 1 && <span className="text-neutral-400"> · {d.name}</span>}
              {d.closed && <span className="text-neutral-400"> (재입장 대기)</span>}
            </button>
          ))}
        </div>
      )}
      {auto && (
        <p role="status" className="mt-1 text-emerald-200">
          허수아비를 치는 중
        </p>
      )}
      {entrance && data && (
        <DungeonEntryConfirm
          entrance={entrance}
          playerLevel={data.character.level}
          now={now}
          pending={pending}
          onCancel={() => setEntering(null)}
          onConfirm={() =>
            submit({ action_id: 'enter_dungeon', target_id: entrance.dungeon_id }, () =>
              setEntering(null),
            )
          }
        />
      )}
      {pending && (
        <p role="status" className="mt-1 text-neutral-400">
          서버 확인을 기다리는 중…
        </p>
      )}
      {rejection && (
        <p role="alert" className="mt-1 text-red-400">
          {rejection}
        </p>
      )}
    </section>
  );
}
