import { useEffect } from 'react';
import { currentGuideStep } from '@/domain/guide';
import { guideStore } from '@/state/guideStore';
import { useGuideStore } from '@/ui/hooks/useGuideStore';
import { useSnapshot } from '@/ui/hooks/useSnapshot';

const btn = 'min-h-11 shrink-0 rounded border px-3 font-semibold hover:bg-neutral-800';

/**
 * First-run guide (CLT-376): one short card at a time on the play tab. "확인" closes the card and
 * shows the next; "다시 보지 않기" ends the guide for this character for good (kept in localStorage
 * per character id). It never blocks play and sends nothing to the server.
 */
export function GuideCard({ className }: { className?: string }) {
  const { data } = useSnapshot();
  const characterId = data?.character.id;
  const loadedFor = useGuideStore((s) => s.characterId);
  const progress = useGuideStore((s) => s.progress);
  useEffect(() => {
    if (characterId !== undefined) guideStore.getState().open(String(characterId));
  }, [characterId]);
  if (characterId === undefined || loadedFor !== String(characterId)) return null;
  const current = currentGuideStep(progress);
  if (!current) return null;
  const { step, index, total } = current;
  const { dismissStep, hideForever } = guideStore.getState();
  return (
    <section
      aria-label="처음이라면"
      className={`flex shrink-0 flex-col gap-1 border-b border-sky-300/40 bg-sky-950/30 px-3 py-1.5 text-sm ${className ?? ''}`}
    >
      <p>
        <span className="font-semibold text-sky-200">
          {index + 1}/{total}
        </span>{' '}
        {step.text}
      </p>
      <div className="flex gap-2">
        <button
          type="button"
          onClick={() => dismissStep(step.id)}
          className={`${btn} border-sky-300/70`}
        >
          확인
        </button>
        <button
          type="button"
          onClick={hideForever}
          className={`${btn} border-neutral-600 font-normal text-neutral-300`}
        >
          다시 보지 않기
        </button>
      </div>
    </section>
  );
}
