/** Under a paged list: 더 보기 while older rows exist, 새로고침 once pages were loaded (the poll stopped). */
export function PagedFooter({
  hasMore,
  loading,
  failed,
  frozen,
  onMore,
  onRefresh,
}: {
  hasMore: boolean;
  loading: boolean;
  failed: boolean;
  frozen: boolean;
  onMore: () => void;
  onRefresh: () => void;
}) {
  if (!hasMore && !frozen) return null;
  return (
    <div className="flex flex-wrap items-center gap-2">
      {hasMore ? (
        <button
          type="button"
          disabled={loading}
          onClick={onMore}
          className="min-h-11 rounded bg-neutral-700 px-4 text-sm disabled:opacity-50"
        >
          {loading ? '불러오는 중…' : '더 보기'}
        </button>
      ) : (
        <span className="text-sm text-neutral-400">끝이다.</span>
      )}
      {frozen ? (
        <button
          type="button"
          onClick={onRefresh}
          className="min-h-11 rounded border border-neutral-600 px-3 text-sm"
        >
          새로고침 (처음부터)
        </button>
      ) : null}
      {failed ? (
        <span role="alert" className="text-sm text-red-300">
          불러오지 못했다.
        </span>
      ) : null}
    </div>
  );
}
