import { formatDuration } from '@/domain/duration';
import { clampPercent } from '@/domain/warView';
import { JOIN_BENEFIT, slotsLabel, type FrontMarker } from '@/domain/warFront';

/**
 * The card under the map for a tapped skirmish marker: sides, where the front stands, phase, slots and what
 * joining gives. Joining itself is the 주변 tab's button; here the player can walk to the front or read the news.
 */
export function WarCard({
  front,
  nowSeconds,
  canMove,
  onMove,
  onNews,
  onClose,
}: {
  front: FrontMarker;
  nowSeconds: number;
  canMove: boolean;
  onMove: () => void;
  onNews: () => void;
  onClose: () => void;
}) {
  const share = clampPercent(front.front, 1);
  const left = Math.max(0, front.nextPhaseAtSeconds - nowSeconds);
  const btn =
    'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-xs hover:bg-neutral-700 disabled:opacity-50';
  return (
    <section
      data-testid="war-card"
      aria-label={`${front.regionName} 국경전`}
      className="rounded border border-rose-700 bg-neutral-900 p-2 text-xs"
    >
      <h3 className="text-sm font-semibold">
        {front.regionName} 국경전 · {front.phase}단계
      </h3>
      <p className="text-neutral-300">
        공격 {front.attackerName} ↔ 방어 {front.defenderName}
      </p>
      <div
        role="progressbar"
        aria-label="전선"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={share}
        aria-valuetext={`공격측이 전선의 ${share}% 차지`}
        className="my-1 flex h-1.5 overflow-hidden rounded bg-sky-700"
      >
        <div className="h-full bg-rose-500" style={{ width: `${share}%` }} />
      </div>
      <p className="text-neutral-300">
        {slotsLabel(front.slotsLeft)} · 다음 단계까지{' '}
        {formatDuration(Math.max(1, Math.round(left / 60)))}
      </p>
      <p className="text-neutral-400">{JOIN_BENEFIT}</p>
      <div className="mt-1 flex flex-wrap gap-1">
        <button type="button" className={btn} disabled={!canMove} onClick={onMove}>
          여기로 이동
        </button>
        <button type="button" className={btn} onClick={onNews}>
          소식 보기
        </button>
        <button type="button" className={btn} onClick={onClose}>
          닫기
        </button>
      </div>
    </section>
  );
}
