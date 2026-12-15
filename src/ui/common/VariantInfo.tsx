import {
  RARITY_CLASS,
  variantView,
  type UnitTraitDef,
  type Variant,
  type VariantView,
} from '@/domain/variant';

/** Rarity chip: shape mark and word, so colour is never the only signal. */
export function RarityChip({ view }: { view: VariantView }) {
  if (!view.rarity) return null;
  return (
    <span
      className={`shrink-0 rounded border px-1.5 py-0.5 text-xs font-semibold ${RARITY_CLASS[view.rarity]}`}
    >
      <span aria-hidden>{view.mark} </span>
      {view.rarityLabel}
    </span>
  );
}

/**
 * Title, rarity, trait chips and an opened-on-tap detail (trait text on a phone has no hover).
 * Draws nothing for an ordinary individual; with `deviations` the rolled stat percentages join the
 * detail, which an ordinary individual with non-zero rolls then shows alone.
 */
export function VariantInfo({
  unitName,
  variant,
  traitDefs,
  deviations = false,
}: {
  unitName: string;
  variant: Variant | null | undefined;
  traitDefs?: readonly UnitTraitDef[];
  deviations?: boolean;
}) {
  const view = variantView(variant, traitDefs);
  if (!view) return null;
  const showDev = deviations && view.deviations.length > 0;
  if (!view.notable && !showDev) return null;
  const hasDetail = view.traits.length > 0 || showDev;
  return (
    <div className="flex flex-col gap-1" aria-label={`${unitName} 개체 정보`} role="group">
      {view.notable && (
        <>
          {(view.rarity || view.title) && (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1">
              <RarityChip view={view} />
              {view.title && <strong className="min-w-0 break-words">{view.title}</strong>}
            </p>
          )}
          {view.traits.length > 0 && (
            <ul aria-label={`${unitName} 특성`} className="flex flex-wrap gap-1">
              {view.traits.map((t) => (
                <li
                  key={t.id}
                  title={t.description}
                  className="rounded bg-neutral-700 px-2 py-0.5 text-xs text-neutral-100"
                >
                  {t.name}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {hasDetail && (
        <details className="text-xs text-neutral-300">
          <summary className="min-h-8 cursor-pointer py-1">
            {view.traits.length > 0 ? '특성 설명' : '능력치 편차'}
            {view.traits.length > 0 && showDev && ' · 능력치 편차'}
          </summary>
          {view.traits.length > 0 && (
            <dl className="mt-1 flex flex-col gap-1">
              {view.traits.map((t) => (
                <div key={t.id}>
                  <dt className="font-semibold text-neutral-100">{t.name}</dt>
                  <dd>{t.description}</dd>
                </div>
              ))}
            </dl>
          )}
          {showDev && (
            <ul
              aria-label={`${unitName} 능력치 편차`}
              className="mt-1 flex flex-wrap gap-x-3 gap-y-1"
            >
              {view.deviations.map((d) => (
                <li key={d.stat} className={d.percent > 0 ? 'text-emerald-300' : 'text-rose-300'}>
                  {d.label} {d.text}
                </li>
              ))}
            </ul>
          )}
        </details>
      )}
    </div>
  );
}
