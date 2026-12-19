import { newsLines, openIncidents, type NewsLine } from '@/domain/newsView';
import type { WorldSnapshot } from '@/domain/snapshot';
import type { Incident } from '@/domain/world';
import { GameClock } from '@/ui/common/GameClock';
import { useEventLog } from '@/ui/hooks/useEventLog';
import { useSnapshot } from '@/ui/hooks/useSnapshot';
import { useUiStore } from '@/ui/hooks/useUiStore';
import { wars as warsOf, type War } from '@/domain/warView';
import { IncidentCard } from './IncidentCard';
import { NewsLineItem } from './NewsLineItem';
import { WarReportCard } from './WarReportCard';

interface Props {
  className?: string;
  /** Phone: a folded summary line inside the play tab instead of the full panel. */
  compact?: boolean;
}

/**
 * 세계 소식 (read-only): open events as cards, then short news lines from confirmed events, newest
 * first. Everything shown is what the server sent (snapshot `world.events`, event stream); the
 * panel never changes game state. The desktop header carries the live imperial date/time.
 */
export function WorldNews({ className, compact = false }: Props) {
  const { data } = useSnapshot();
  const log = useEventLog();
  const lines = newsLines(log);
  const incidents = openIncidents(data?.world);
  const wars = warsOf(log);
  if (compact) {
    return (
      <CompactNews
        className={className}
        data={data}
        incidents={incidents}
        lines={lines}
        wars={wars}
      />
    );
  }
  return (
    <section aria-label="세계 소식" className={`flex min-h-0 flex-col ${className ?? ''}`}>
      <header className="border-b border-neutral-700 px-3 py-2">
        <h2 className="text-xs text-neutral-400">세계 소식</h2>
        {data ? (
          <GameClock clock={data.clock} withPeriod className="text-base text-neutral-100" />
        ) : (
          <p className="text-neutral-400">불러오는 중…</p>
        )}
      </header>
      <div className="min-h-0 flex-1 overflow-y-auto px-3 py-2">
        <NewsBody data={data} incidents={incidents} lines={lines} wars={wars} />
      </div>
    </section>
  );
}

interface BodyProps {
  data: WorldSnapshot | undefined;
  incidents: Incident[];
  lines: NewsLine[];
  wars: War[];
}

function NewsBody({ data, incidents, lines, wars }: BodyProps) {
  const focused = useUiStore((s) => s.focusedIncident);
  const focusWar = useUiStore((s) => s.focusWar);
  const setTab = useUiStore((s) => s.setMobileTab);
  const setRefTab = useUiStore((s) => s.setRefTab);
  const showOnMap = (eventId: string) => {
    focusWar(eventId);
    setTab('map');
    setRefTab('map');
  };
  if (!data) return null;
  const regionName = (id: string) => data.map.regions.find((r) => r.id === id)?.name ?? id;
  if (incidents.length === 0 && lines.length === 0 && wars.length === 0) {
    return <p className="py-4 text-center text-neutral-400">소식이 아직 없습니다.</p>;
  }
  return (
    <>
      {incidents.length > 0 && (
        <ul aria-label="사건" className="mb-2 flex flex-col gap-1.5">
          {incidents.map((e) => (
            <IncidentCard
              key={e.id}
              incident={e}
              regionName={regionName(e.region_id)}
              clock={data.clock}
              highlighted={focused === e.id}
              canContribute={data.available_actions.includes('contribute_event')}
            />
          ))}
        </ul>
      )}
      {wars.length > 0 && (
        <ul aria-label="국경전" className="mb-2 flex flex-col gap-1.5">
          {wars.map((w) => (
            <WarReportCard
              key={w.eventId}
              war={w}
              title={data.world?.events.find((e) => e.id === w.eventId)?.title ?? '국경전'}
              factions={data.world?.factions ?? []}
              regionName={regionName}
              onShowOnMap={
                data.world?.wars?.some((f) => f.event_id === w.eventId && f.site)
                  ? () => showOnMap(w.eventId)
                  : undefined
              }
            />
          ))}
        </ul>
      )}
      {lines.length > 0 && (
        <ul aria-label="최근 소식" className="flex flex-col">
          {lines.map((l) => (
            <NewsLineItem key={l.seq} line={l} />
          ))}
        </ul>
      )}
    </>
  );
}

function CompactNews({ className, ...body }: BodyProps & { className?: string }) {
  const open = useUiStore((s) => s.newsOpen);
  const setOpen = useUiStore((s) => s.setNewsOpen);
  const summary =
    body.lines[0]?.text ??
    (body.incidents.length > 0
      ? `진행 중인 사건 ${body.incidents.length}건${body.data?.available_actions.includes('contribute_event') ? ' · 기여 가능' : ''}`
      : '새 소식 없음');
  return (
    <section
      aria-label="세계 소식 요약"
      className={`flex flex-col border-b border-neutral-700 ${className ?? ''}`}
    >
      <h2 className="m-0">
        <button
          type="button"
          aria-expanded={open}
          aria-controls="news-body"
          onClick={() => setOpen(!open)}
          className="flex min-h-11 w-full items-center gap-2 px-3 text-left text-sm hover:bg-neutral-800"
        >
          <span className="shrink-0 font-semibold">세계 소식</span>
          <span className="min-w-0 flex-1 truncate text-neutral-300">{summary}</span>
          <span aria-hidden>{open ? '▾' : '▴'}</span>
        </button>
      </h2>
      {open && (
        <div id="news-body" className="max-h-60 overflow-y-auto px-3 pb-2">
          <NewsBody {...body} />
        </div>
      )}
    </section>
  );
}
