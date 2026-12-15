import { placeCardView } from '@/domain/placeCard';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';

const button =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * Place card above the play log while the character stands (CLT-99): name of place, [이동] (opens
 * the map), [쉬기], [상점], [던전 입장]. A button shows only while the server offers its action; the
 * server's refusal appears inside the card. Folds to the title row to leave room for the log.
 */
export function PlaceCard({ className }: { className?: string }) {
  const { data } = useSnapshot();
  const { submit, pending, rejection } = useGuardedSubmit();
  const folded = useUiStore((s) => s.placeCardFolded);
  const setFolded = useUiStore((s) => s.setPlaceCardFolded);
  const setTab = useUiStore((s) => s.setMobileTab);
  const setRefTab = useUiStore((s) => s.setRefTab);
  const setShopOpen = useUiStore((s) => s.setShopOpen);
  const view = data ? placeCardView(data) : null;
  if (!view) return null;
  const hasButtons = view.canMove || view.canRest || view.canShop || view.dungeons.length > 0;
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
          {view.canMove && (
            <button
              type="button"
              onClick={() => {
                setTab('map');
                setRefTab('map');
              }}
              className={button}
            >
              이동
            </button>
          )}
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
          {view.dungeons.map((d) => (
            <button
              key={d.dungeon_id}
              type="button"
              disabled={pending || d.closed}
              onClick={() => submit({ action_id: 'enter_dungeon', target_id: d.dungeon_id })}
              className={button}
            >
              던전 입장<span className="sr-only"> {d.name}</span>
              {view.dungeons.length > 1 && <span className="text-neutral-400"> · {d.name}</span>}
              {d.closed && <span className="text-neutral-400"> (재입장 대기)</span>}
            </button>
          ))}
        </div>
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
