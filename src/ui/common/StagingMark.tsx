import type { EventStaging } from '@/domain/ai';

/**
 * Where a staged text came from, kept quiet: a small muted glyph only for AI text (template is the
 * default and shows nothing). Screen readers get the words; the glyph is not the only cue.
 */
export function StagingMark({ staging }: { staging?: EventStaging }) {
  if (staging?.source !== 'ai') return null;
  return (
    <span
      data-staging-source="ai"
      title="AI 가 쓴 연출 문구"
      className="ml-1 text-[10px] text-neutral-500 select-none"
    >
      <span aria-hidden="true">✎</span>
      <span className="sr-only"> (AI 연출)</span>
    </span>
  );
}
