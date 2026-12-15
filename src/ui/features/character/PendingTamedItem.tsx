import { useState } from 'react';
import { actionLabel } from '@/domain/actionView';
import type { ActionDraft, ActionId } from '@/domain/actions';
import type { Unit } from '@/domain/army';
import type { UnitTraitDef } from '@/domain/variant';
import { VariantInfo } from '@/ui/common/VariantInfo';
import { ReplacePicker } from './ReplacePicker';

type Step = 'replace' | 'confirm_release' | null;

interface Props {
  unit: Unit;
  army: Unit[];
  /** Server-offered actions (`snapshot.available_actions`); the client computes no slots. */
  offered: readonly ActionId[];
  busy: boolean;
  unitTraits?: UnitTraitDef[];
  onSubmit(draft: ActionDraft): void;
}

const buttonClass =
  'min-h-11 rounded border border-neutral-500 px-3 hover:bg-neutral-700 disabled:opacity-50';

/** One waiting capture with the actions the server currently offers; others stay disabled. */
export function PendingTamedItem({ unit, army, offered, busy, unitTraits, onSubmit }: Props) {
  const [step, setStep] = useState<Step>(null);
  const target_id = String(unit.id);
  const can = (id: ActionId) => offered.includes(id) && !busy;
  const act = (id: ActionId) => (
    <button
      type="button"
      disabled={!can(id)}
      onClick={() => {
        if (id === 'replace_unit') setStep('replace');
        else if (id === 'release_unit') setStep('confirm_release');
        else onSubmit({ action_id: id, target_id });
      }}
      className={buttonClass}
    >
      {actionLabel(id)}
      <span className="sr-only"> {unit.name}</span>
    </button>
  );

  return (
    <li className="flex flex-col gap-2 rounded bg-neutral-800 px-2 py-1">
      <div className="flex items-center justify-between gap-2">
        <span>
          {unit.name} <span className="text-neutral-400">(보류)</span>
        </span>
        <span className="tabular-nums">
          HP {unit.hp}/{unit.stats.max_hp}
        </span>
      </div>
      <VariantInfo unitName={unit.name} variant={unit.variant} traitDefs={unitTraits} deviations />
      {unit.level !== undefined && (
        <p className="text-xs text-neutral-400">
          Lv {unit.level} · 성장은 부대에 있을 때만 진행됩니다.
        </p>
      )}
      <div className="flex flex-wrap gap-2">
        {act('enlist_unit')}
        {act('replace_unit')}
        {act('release_unit')}
      </div>
      {step === 'replace' && offered.includes('replace_unit') && (
        <ReplacePicker
          incoming={unit}
          army={army}
          disabled={busy}
          onPick={(replace_target_id) => {
            setStep(null);
            onSubmit({ action_id: 'replace_unit', target_id, replace_target_id });
          }}
          onClose={() => setStep(null)}
        />
      )}
      {step === 'confirm_release' && offered.includes('release_unit') && (
        <div role="group" aria-label={`${unit.name} 방생 확인`} className="flex items-center gap-2">
          <span className="text-neutral-300">
            {unit.name}을(를) 방생할까요? 되돌릴 수 없습니다.
          </span>
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setStep(null);
              onSubmit({ action_id: 'release_unit', target_id });
            }}
            className={buttonClass}
          >
            방생 확인
          </button>
          <button
            type="button"
            onClick={() => setStep(null)}
            className="min-h-11 rounded px-3 text-neutral-400 hover:bg-neutral-800"
          >
            취소
          </button>
        </div>
      )}
    </li>
  );
}
