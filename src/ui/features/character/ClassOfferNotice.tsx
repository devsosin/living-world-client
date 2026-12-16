import { classOffers } from '@/domain/dialogue';
import { jobLabel } from '@/domain/labels';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';

/**
 * 전직 제안 알림 (CLT-135, D-113): shown while the snapshot lists `class_offers`, so it has no
 * timer and goes away only when the server withdraws the offer or the class is chosen. The log
 * carries the server's own wording (`class_offer_available.text`); this is the way to the job sheet.
 */
export function ClassOfferNotice({ className }: { className?: string }) {
  const { data } = useSnapshot();
  const setTab = useUiStore((s) => s.setMobileTab);
  const setSheetTab = useUiStore((s) => s.setSheetTab);
  const offers = data ? classOffers(data) : [];
  if (offers.length === 0) return null;
  const names = offers.map((o) => jobLabel(o.class_id)).join(', ');
  return (
    <div
      role="status"
      className={`flex shrink-0 items-center gap-2 border-b border-amber-300/40 bg-amber-950/30 px-3 py-1 text-sm ${className ?? ''}`}
    >
      <span className="flex-1">
        <span className="font-semibold text-amber-200">직업 제안 {offers.length}건</span>
        <span className="text-neutral-300"> · {names}</span>
      </span>
      <button
        type="button"
        onClick={() => {
          setSheetTab('class');
          setTab('character');
        }}
        className="min-h-11 rounded border border-amber-300/70 px-3 font-semibold hover:bg-neutral-800"
      >
        직업 시트 보기
      </button>
    </div>
  );
}
