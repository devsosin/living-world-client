import { StagingMark } from '@/ui/common/StagingMark';
import type { NewsLine, NewsTone } from '@/domain/newsView';

const TONE: Record<NewsTone, string> = {
  alert: 'bg-amber-700 text-white',
  info: 'bg-neutral-700 text-neutral-200',
  good: 'bg-emerald-800 text-white',
  bad: 'bg-rose-800 text-white',
};

/** One short news line: chip (with text, not color alone) + the server's wording. */
export function NewsLineItem({ line }: { line: NewsLine }) {
  return (
    <li className="flex items-baseline gap-2 py-0.5 text-sm">
      <span className={`shrink-0 rounded px-1.5 text-xs ${TONE[line.tone]}`}>{line.tag}</span>
      <span>{line.text}</span>
      <StagingMark staging={line.staging} />
    </li>
  );
}
