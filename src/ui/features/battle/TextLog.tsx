import { memo, useEffect, useRef } from 'react';
import type { LogLine } from '@/domain/battle';

/** Text log of what the frames reported; also the screen-reader view of the fight. */
export const TextLog = memo(function TextLog({
  lines,
  className,
}: {
  lines: LogLine[];
  className?: string;
}) {
  const end = useRef<HTMLLIElement>(null);
  useEffect(() => {
    end.current?.scrollIntoView?.({ block: 'nearest' });
  }, [lines.length]);
  return (
    <ol
      role="log"
      aria-label="전투 기록"
      aria-live="polite"
      className={`overflow-y-auto text-sm ${className ?? ''}`}
    >
      {lines.length === 0 && <li className="text-neutral-400">아직 기록이 없습니다.</li>}
      {lines.map((l, i) => (
        <li key={i}>
          <span className="text-neutral-400">[{l.tick}]</span> {l.text}
        </li>
      ))}
      <li ref={end} aria-hidden />
    </ol>
  );
});
