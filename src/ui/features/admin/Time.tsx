/** An ISO time in the operator's locale. */
export function Time({ iso }: { iso: string }) {
  return (
    <time dateTime={iso} className="text-neutral-400">
      {new Date(iso).toLocaleString('ko-KR', { dateStyle: 'short', timeStyle: 'medium' })}
    </time>
  );
}
