import type { Army } from '@/domain/army';
import { desertionRisks, upkeepView } from '@/domain/upkeep';

/** "다음 정산 예상" (wages, food vs holdings, shortfall warning) and the desertion warning. All numbers are the server's. */
export function UpkeepPreview({ army }: { army: Army }) {
  const risks = desertionRisks(army);
  const preview = army.upkeep_preview;
  const view = preview ? upkeepView(preview) : null;
  if (!view && risks.length === 0) return null;
  return (
    <div className="flex flex-col gap-2">
      {risks.length > 0 && (
        <p
          role="alert"
          className="rounded border border-red-500/70 bg-red-950/60 px-2 py-1 text-red-200"
        >
          이탈 위험: {risks.map((u) => u.name).join(', ')} — 사기가 20 미만이라 전투에 나서지 않고,
          0 이 되면 부대를 떠납니다.
        </p>
      )}
      {view && (
        <section
          aria-label="다음 정산 예상"
          className="flex flex-col gap-1 rounded bg-neutral-800 px-2 py-1"
        >
          <h4 className="text-xs font-semibold text-neutral-300">다음 정산 예상</h4>
          <ul className="flex flex-col gap-0.5">
            {view.lines.map((l) => (
              <li key={l.key} className="flex items-baseline justify-between gap-2">
                <span>{l.label}</span>
                <span className="tabular-nums">
                  필요 {l.needed} / 보유 {l.have}
                  {l.missing > 0 && <span className="ml-2 text-red-300">부족 {l.missing}</span>}
                </span>
              </li>
            ))}
          </ul>
          {view.short ? (
            <p role="alert" className="text-xs text-red-300">
              모자라면 체불·굶음으로 부대원의 사기가 떨어집니다.
            </p>
          ) : (
            <p className="text-xs text-neutral-400">충분합니다. 사기가 조금 오릅니다.</p>
          )}
        </section>
      )}
    </div>
  );
}
