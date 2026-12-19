import { Sheet } from '@/ui/common/Sheet';
import type { BattleRecord } from '@/domain/battle';
import { usePartyNames } from '@/ui/hooks/usePartyNames';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useBattleRecords } from '@/ui/hooks/useReplay';
import { useUiStore } from '@/ui/hooks/useUiStore';

const btn =
  'min-h-11 rounded border border-neutral-500 bg-neutral-800 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

const WHEN = new Intl.DateTimeFormat('ko-KR', {
  timeZone: 'Asia/Seoul',
  month: 'numeric',
  day: 'numeric',
  hour: '2-digit',
  minute: '2-digit',
});

/** 전투 기록 목록 (design/31): the character's stored battles, newest first; a tap opens its replay. Times are KST. */
export function BattleRecordsSheet() {
  const open = useUiStore((s) => s.recordsOpen);
  return open ? <RecordsBody /> : null;
}

function RecordsBody() {
  const setOpen = useUiStore((s) => s.setRecordsOpen);
  const openReplay = useUiStore((s) => s.openReplay);
  const characterId = useSnapshot().data?.character.id;
  const q = useBattleRecords(characterId, true);
  const close = () => setOpen(false);
  const rows = q.data?.pages.flatMap((p) => p.battles) ?? [];
  return (
    <Sheet title="전투 기록" onClose={close}>
      {q.isPending ? (
        <p role="status" className="text-sm text-neutral-300">
          불러오는 중…
        </p>
      ) : q.isError ? (
        <p role="alert" className="text-sm text-red-300">
          전투 기록을 불러오지 못했습니다.
        </p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-neutral-400">다시 볼 수 있는 전투가 아직 없습니다.</p>
      ) : (
        <ul aria-label="전투 기록 목록" className="flex flex-col gap-2">
          {rows.map((r) => (
            <RecordRow key={r.battle_id} record={r} onOpen={() => openReplay(r.battle_id)} />
          ))}
        </ul>
      )}
      {q.hasNextPage && (
        <button
          type="button"
          disabled={q.isFetchingNextPage}
          onClick={() => void q.fetchNextPage()}
          className={btn}
        >
          더 보기
        </button>
      )}
    </Sheet>
  );
}

function RecordRow({ record, onOpen }: { record: BattleRecord; onOpen: () => void }) {
  const { nameOf } = usePartyNames();
  const names = record.members?.map(nameOf).join(', ');
  return (
    <li className="flex items-center gap-2 rounded border border-neutral-700 p-2">
      <div className="min-w-0 flex-1">
        <p className="text-sm font-semibold">
          {record.joint && (
            <span className="mr-1.5 rounded bg-teal-700 px-1.5 text-xs font-normal text-white">
              공동
            </span>
          )}
          {record.summary}
        </p>
        {record.joint && names && (
          <p aria-label="참가자" className="truncate text-xs text-neutral-300">
            {names}
          </p>
        )}
        <p className="text-xs text-neutral-400">
          {WHEN.format(record.ended_at_ms)} KST
          {record.highlight && <span className="ml-2 text-amber-200">보호됨</span>}
          {record.rule_outdated && <span className="ml-2 text-amber-200">옛 규칙 버전</span>}
        </p>
      </div>
      <button
        type="button"
        onClick={onOpen}
        aria-label={`${record.summary} 다시 보기`}
        className={btn}
      >
        다시 보기
      </button>
    </li>
  );
}
