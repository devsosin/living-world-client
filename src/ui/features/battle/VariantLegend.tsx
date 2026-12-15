import { memo, useMemo } from 'react';
import type { BattleStartInfo } from '@/domain/battle';
import type { EntityId } from '@/domain/types';
import { variantView, NOTABLE_LABEL, type UnitTraitDef } from '@/domain/variant';
import { RarityChip } from '@/ui/common/VariantInfo';
import { SIDE_LABEL } from './fieldView';

/**
 * 특이한 개체 of this battle (enemies and allies), from the start info (frames carry no variant).
 * A closed list on a phone, where a unit's tooltip cannot be hovered. No stat deviations here.
 */
export const VariantLegend = memo(function VariantLegend({
  start,
  names,
  traitDefs,
}: {
  start: BattleStartInfo;
  names: ReadonlyMap<EntityId, string>;
  traitDefs?: readonly UnitTraitDef[];
}) {
  const rows = useMemo(
    () =>
      start.units.flatMap((u) => {
        const view = variantView(u.variant, traitDefs);
        return view?.notable ? [{ unit: u, view }] : [];
      }),
    [start.units, traitDefs],
  );
  if (rows.length === 0) return null;
  return (
    <details className="px-2 text-sm" data-testid="variant-legend">
      <summary className="min-h-9 cursor-pointer py-1 font-semibold">
        {NOTABLE_LABEL} {rows.length}
      </summary>
      <ul aria-label={NOTABLE_LABEL} className="flex flex-col gap-2 pb-1">
        {rows.map(({ unit, view }) => (
          <li key={unit.id} className="flex flex-col gap-0.5">
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <span className="text-xs text-neutral-400">{SIDE_LABEL[unit.side]}</span>
              <RarityChip view={view} />
              <strong className="min-w-0 break-words">
                {view.title ?? names.get(unit.id) ?? ''}
              </strong>
            </p>
            {view.traits.map((t) => (
              <p key={t.id} className="text-xs text-neutral-300">
                <span className="font-semibold text-neutral-100">{t.name}</span> {t.description}
              </p>
            ))}
          </li>
        ))}
      </ul>
    </details>
  );
});
