import { summarizeArmy, type Army, type Unit } from '@/domain/army';

function unitKindLabel(unit: Unit): string {
  switch (unit.kind.type) {
    case 'mercenary':
      return '용병';
    case 'soldier':
      return '사병';
    case 'captured_monster':
      return '포획 몬스터';
  }
}

/** Counts, `n/8` command slots and the unit list. Solo play (no units) gets an empty state. */
export function ArmySummary({ army }: { army: Army }) {
  const sum = summarizeArmy(army);
  return (
    <section aria-label="부대" className="flex flex-col gap-1 text-sm">
      <div className="flex items-baseline justify-between">
        <h3 className="font-semibold">부대</h3>
        <span aria-label="지휘 슬롯">
          지휘 슬롯 {sum.used}/{sum.limit}
        </span>
      </div>
      <p className="text-neutral-400">
        용병 {sum.mercenaries} · 사병 {sum.soldiers} · 몬스터 {sum.monsters}
      </p>
      {army.units.length === 0 ? (
        <p className="text-neutral-500">부대원이 없습니다. 혼자서 성장하고 스킬을 익히세요.</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {army.units.map((u) => (
            <li
              key={u.id}
              className="flex items-center justify-between rounded bg-neutral-800 px-2 py-1"
            >
              <span>
                {u.name} <span className="text-neutral-400">({unitKindLabel(u)})</span>
              </span>
              <span className="tabular-nums">
                HP {u.hp}/{u.stats.max_hp}
                {u.status === 'injured' && <span className="ml-1 text-red-400">부상</span>}
              </span>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
