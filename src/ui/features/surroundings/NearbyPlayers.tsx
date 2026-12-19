import { nearbyPlayers, partyPlayers } from '@/domain/partyView';
import type { WorldSnapshot } from '@/domain/snapshot';
import { directionText } from '@/domain/nearbyView';
import { Meter } from '@/ui/common/Meter';

/**
 * 근처의 모험가: the other players the server lets this character see. Party members come with exact HP;
 * everyone else is only a name, job, bearing and rounded distance (D-191) — nothing more is shown because
 * nothing more is sent. Renders nothing when no one is around.
 */
export function NearbyPlayers({ snapshot }: { snapshot: Pick<WorldSnapshot, 'players'> }) {
  const party = partyPlayers(snapshot);
  const others = nearbyPlayers(snapshot);
  if (party.length + others.length === 0) return null;
  return (
    <section aria-label="근처의 모험가" className="flex flex-col px-1 pb-1">
      <h3 className="px-2 pt-1 text-xs text-neutral-400">
        근처의 모험가 <span className="text-neutral-500">{party.length + others.length}</span>
      </h3>
      <ul className="flex flex-col">
        {party.map((p) => (
          <li
            key={p.id}
            data-testid={`adventurer-party-${p.id}`}
            className="flex min-h-11 items-center gap-2 rounded px-2 py-1"
          >
            <span aria-hidden className="w-8 shrink-0 text-center text-lg">
              🧑‍🤝‍🧑
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="flex min-w-0 items-center gap-1.5 text-sm">
                <span className="truncate">{p.name}</span>
                <span className="shrink-0 text-xs text-neutral-400">{p.job}</span>
                {!p.online && <span className="shrink-0 text-xs text-neutral-400">오프라인</span>}
              </span>
              <span className="flex items-center gap-2 text-xs text-neutral-400">
                <span>HP</span>
                <Meter
                  layout="bar"
                  label={`${p.name} HP`}
                  value={p.hp}
                  max={p.max_hp}
                  barClass="bg-rose-500"
                />
              </span>
            </span>
            <span className="shrink-0 rounded border border-sky-400/60 bg-sky-950/50 px-1.5 py-0.5 text-xs text-sky-200">
              파티
            </span>
          </li>
        ))}
        {others.map((p, i) => (
          // The server sends no id for non-party players; the list is replaced whole, so the index is the key.
          <li key={i} className="flex min-h-11 items-center gap-2 rounded px-2 py-1">
            <span aria-hidden className="w-8 shrink-0 text-center text-lg">
              🧍
            </span>
            <span className="flex min-w-0 flex-1 flex-col">
              <span className="flex min-w-0 items-center gap-1.5 text-sm">
                <span className="truncate">{p.name}</span>
                <span className="shrink-0 text-xs text-neutral-400">{p.job}</span>
              </span>
              <span className="text-xs text-neutral-400">{directionText(p)}</span>
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
