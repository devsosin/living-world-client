import { useState } from 'react';
import { MOVE_MODE_LABELS, RUN_TRACE_HINT } from '@/domain/moveMode';
import type { MoveMode } from '@/domain/path';
import {
  attitudeLabel,
  nearbyKindLabel,
  sizeLabel,
  trendLabel,
  type NearbyEntry,
} from '@/domain/nearby';
import {
  attitudeTone,
  directionText,
  ENCOUNTER_LOCKED_MESSAGE,
  ENGAGED_LABEL,
} from '@/domain/nearbyView';
import { NearbyIcon } from '@/ui/common/NearbyIcon';
import { Sheet } from '@/ui/common/Sheet';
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
  const [mode, setMode] = useState<MoveMode>('walk');
  const locked = entry.engaged === true;
  const rows: [string, string][] = [
    ['종류', nearbyKindLabel(entry.kind)],
    ...(entry.size ? ([['규모', sizeLabel(entry.size)]] as [string, string][]) : []),
    ['방향·거리', directionText(entry)],
    ...(entry.trend ? ([['움직임', trendLabel(entry.trend)]] as [string, string][]) : []),
  ];
  return (
    <Sheet title={entry.label} onClose={onClose}>
      <div className="flex flex-wrap items-center gap-2">
        <span aria-hidden className="text-xl">
          <NearbyIcon kind={entry.kind} />
        </span>
        {isNotable(entry) && <NotableChip />}
        {locked && (
          <span className="rounded border border-amber-300/70 bg-amber-900/40 px-1.5 py-0.5 text-xs text-amber-200">
            {ENGAGED_LABEL}
          </span>
        )}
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
      {locked && <p className="text-sm text-amber-200">{ENCOUNTER_LOCKED_MESSAGE}</p>}
      {!locked && !canApproach && (
        <p className="text-sm text-neutral-400">지금은 다가갈 수 없다.</p>
      )}
      {!locked && canApproach && (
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
          {mode === 'run' && <p className="basis-full text-xs text-amber-200">{RUN_TRACE_HINT}</p>}
        </div>
      )}
      {(canApproach || locked) && (
        <button
          type="button"
          disabled={pending || locked}
          onClick={() => onApproach(mode)}
          className="min-h-11 rounded border border-amber-300/70 bg-amber-900/40 px-3 text-sm font-semibold hover:bg-amber-900/70 disabled:opacity-50"
        >
          접근하기
        </button>
      )}
    </Sheet>
  );
}
