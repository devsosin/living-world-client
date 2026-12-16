import { useEffect, useRef, useState } from 'react';
import { MOVE_MODE_LABELS, RUN_TRACE_HINT } from '@/domain/moveMode';
import type { MoveMode } from '@/domain/path';
import {
  attitudeLabel,
  nearbyKindLabel,
  sizeLabel,
  trendLabel,
  type NearbyEntry,
} from '@/domain/nearby';
import { attitudeTone, directionText } from '@/domain/nearbyView';
import { NearbyIcon } from '@/ui/common/NearbyIcon';
import { TONE_CLASS } from '@/ui/common/nearbyTone';
import { NotableChip } from './NotableChip';
import { isNotable } from '@/domain/variant';

interface Props {
  entry: NearbyEntry;
  /** The server offers `approach_nearby` right now. */
  canApproach: boolean;
  pending: boolean;
  onApproach: (mode: MoveMode) => void;
  onClose: () => void;
}

/** Detail of one entry (kind, size, attitude, bearing and distance) with the `접근하기` button. */
export function NearbySheet({ entry, canApproach, pending, onApproach, onClose }: Props) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const [mode, setMode] = useState<MoveMode>('walk');
  useEffect(() => closeRef.current?.focus(), []);
  const rows: [string, string][] = [
    ['종류', nearbyKindLabel(entry.kind)],
    ...(entry.size ? ([['규모', sizeLabel(entry.size)]] as [string, string][]) : []),
    ['방향·거리', directionText(entry)],
    ...(entry.trend ? ([['움직임', trendLabel(entry.trend)]] as [string, string][]) : []),
  ];
  return (
    <>
      <div aria-hidden className="fixed inset-0 z-20 bg-black/50" onClick={onClose} />
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="nearby-sheet-title"
        onKeyDown={(e) => e.key === 'Escape' && onClose()}
        className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-3 rounded-t-xl border border-neutral-600 bg-neutral-900 p-4 shadow-xl lg:inset-x-auto lg:bottom-4 lg:left-4 lg:w-80 lg:rounded-xl"
      >
        <div className="flex items-center gap-2">
          <span aria-hidden className="text-xl">
            <NearbyIcon kind={entry.kind} />
          </span>
          <h2 id="nearby-sheet-title" className="min-w-0 flex-1 truncate text-base font-semibold">
            {entry.label}
          </h2>
          {isNotable(entry) && <NotableChip />}
          <span
            className={`rounded border px-1.5 py-0.5 text-xs ${TONE_CLASS[attitudeTone(entry.attitude)]}`}
          >
            {attitudeLabel(entry.attitude)}
          </span>
        </div>
        <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-sm">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="text-neutral-400">{k}</dt>
              <dd>{v}</dd>
            </div>
          ))}
        </dl>
        {!canApproach && <p className="text-sm text-neutral-400">지금은 다가갈 수 없다.</p>}
        {canApproach && (
          <div role="group" aria-label="접근 수단" className="flex flex-wrap items-center gap-2">
            {(['walk', 'run'] as const).map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={mode === m}
                onClick={() => setMode(m)}
                className={`min-h-11 rounded border px-3 text-sm ${mode === m ? 'border-amber-300 bg-amber-300/10 text-amber-200' : 'border-neutral-600'}`}
              >
                {MOVE_MODE_LABELS[m]}
              </button>
            ))}
            {mode === 'run' && (
              <p className="basis-full text-xs text-amber-200">{RUN_TRACE_HINT}</p>
            )}
          </div>
        )}
        <div className="flex gap-2">
          {canApproach && (
            <button
              type="button"
              disabled={pending}
              onClick={() => onApproach(mode)}
              className="min-h-11 flex-1 rounded border border-amber-300/70 bg-amber-900/40 px-3 text-sm font-semibold hover:bg-amber-900/70 disabled:opacity-50"
            >
              접근하기
            </button>
          )}
          <button
            ref={closeRef}
            type="button"
            onClick={onClose}
            className="min-h-11 rounded border border-neutral-500 bg-neutral-800 px-4 text-sm hover:bg-neutral-700"
          >
            닫기
          </button>
        </div>
      </div>
    </>
  );
}
