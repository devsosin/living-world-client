import { useEffect, useRef } from 'react';
import { entryView } from '@/domain/dungeonView';
import type { DungeonEntrance } from '@/domain/places';
import { AtlasIcon } from '@/ui/common/AtlasIcon';

const btn =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * Confirm before `enter_dungeon`: says plainly that the entrance room is a fight, shows the
 * recommended level (warning when the character is below it) and the cooldown while closed.
 * The server still decides; a refusal appears on the place card.
 */
export function DungeonEntryConfirm(props: {
  entrance: DungeonEntrance;
  playerLevel: number;
  /** Game seconds now. */
  now: number;
  pending: boolean;
  onCancel: () => void;
  onConfirm: () => void;
}) {
  const { entrance, pending } = props;
  const cancel = useRef<HTMLButtonElement>(null);
  useEffect(() => cancel.current?.focus(), []);
  const v = entryView(entrance, props.playerLevel, props.now);
  return (
    <>
      <div aria-hidden className="fixed inset-0 z-20 bg-black/50" onClick={props.onCancel} />
      <div
        role="alertdialog"
        aria-modal="true"
        aria-labelledby="entry-title"
        onKeyDown={(e) => e.key === 'Escape' && props.onCancel()}
        className="fixed inset-x-0 bottom-0 z-30 flex flex-col gap-3 rounded-t-xl border border-neutral-600 bg-neutral-900 p-4 shadow-xl lg:inset-x-auto lg:bottom-1/3 lg:left-1/2 lg:w-96 lg:-translate-x-1/2 lg:rounded-xl"
      >
        <h2 id="entry-title" className="flex items-center gap-2 text-base font-semibold">
          <AtlasIcon group="map" name="node_dungeon" fallback={<span aria-hidden>⛰</span>} />
          {v.title}
        </h2>
        <ul className="list-disc pl-5 text-sm text-neutral-200">
          {v.lines.map((l) => (
            <li key={l}>{l}</li>
          ))}
        </ul>
        {v.levelWarning && <p className="text-sm text-amber-300">{v.levelWarning}</p>}
        {v.cooldown && <p className="text-sm text-neutral-300">{v.cooldown}</p>}
        <div className="flex gap-2">
          <button ref={cancel} type="button" onClick={props.onCancel} className={`${btn} flex-1`}>
            취소
          </button>
          <button
            type="button"
            disabled={pending || v.cooldown !== null}
            onClick={props.onConfirm}
            className={`${btn} flex-1 border-amber-300 font-semibold text-amber-200`}
          >
            들어가서 싸운다
          </button>
        </div>
      </div>
    </>
  );
}
