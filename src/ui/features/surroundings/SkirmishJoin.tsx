import { useGameSeconds } from '@/ui/hooks/useGameSeconds';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { ApiError } from '@/application/errors';
import { AtlasIcon } from '@/ui/common/AtlasIcon';
import {
  JOIN_BENEFIT,
  canJoin,
  skirmishOffers,
  skirmishRejection,
  slotsLabel,
} from '@/domain/warFront';

const explain = (e: Error) =>
  skirmishRejection(e instanceof ApiError ? (e.code ?? undefined) : undefined, e.message);

/**
 * "접전 참가" (design/40 3.3): while the server offers `join_skirmish` (the character stands near the front point and
 * the phase is not over) the 주변 tab shows a clear button. The answer is the server's: a refusal is shown in short text.
 */
export function SkirmishJoin() {
  const { data, dataUpdatedAt } = useSnapshot();
  const { submit, pending, rejection } = useGuardedSubmit(explain);
  const specials = data?.special_actions ?? [];
  const timed = specials.some((a) => a.expires_at_seconds !== undefined);
  const now = useGameSeconds(
    data?.clock ?? { game_time_seconds: 0, time_scale: 1, server_time_ms: 0 },
    dataUpdatedAt,
    timed,
  );
  if (!data) return null;
  const offers = skirmishOffers(specials, data.map, data.world, timed ? now : undefined);
  if (offers.length === 0) return null;
  return (
    <section aria-label="접전" className="flex flex-col gap-2 px-3 py-2">
      {offers.map((o) => (
        <div key={o.special.id} className="rounded border border-rose-700 bg-neutral-900 p-2">
          <p className="text-sm font-semibold">
            {o.regionName} 접전지 · {slotsLabel(o.slotsLeft ?? 1)}
          </p>
          <p className="text-xs text-neutral-400">{JOIN_BENEFIT}</p>
          <button
            type="button"
            disabled={pending || !canJoin(o)}
            onClick={() => submit({ action_id: 'join_skirmish', target_id: o.special.target_id })}
            className="mt-1 flex min-h-11 w-full items-center justify-center gap-2 rounded border border-rose-400 bg-rose-900 px-3 font-semibold hover:bg-rose-800 disabled:opacity-50"
          >
            <AtlasIcon
              group="ui"
              name="icon_skirmish_join"
              scale={1}
              fallback={<span aria-hidden>⚔</span>}
            />
            접전 참가
          </button>
        </div>
      ))}
      {rejection && (
        <p role="alert" className="text-sm text-red-400">
          {rejection}
        </p>
      )}
    </section>
  );
}
