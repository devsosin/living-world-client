import { useEffect, useMemo, useRef, useState } from 'react';
import { allowedMaxCol, cellLabel, type FormationCell } from '@/domain/formation';
import {
  BLOCKED_LABEL,
  cellOf,
  formationRoster,
  placeUnit,
  placementsOf,
  removeUnit,
  sameCells,
  unitAt,
} from '@/domain/formationView';
import type { WorldSnapshot } from '@/domain/snapshot';
import { formationStore } from '@/state/formationStore';
import { useFormationStore } from '@/ui/hooks/useFormationStore';
import { useGuardedSubmit } from '@/ui/hooks/useGuardedSubmit';
import { useDesktop } from '@/ui/hooks/useDesktop';
import { FieldThumbnail } from './FieldThumbnail';
import { FormationGridView } from './FormationGrid';

const button =
  'min-h-11 rounded border border-neutral-500 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50';

/**
 * 진형: place the player and army units on the battle grid before a fight (design/28). Edits are a
 * local draft; "저장" sends one `set_formation` (full replacement) and the screen follows the
 * snapshot the server confirms. The grid and placeable cells are the server's; rejections show verbatim.
 */
export function FormationEditor({ snapshot }: { snapshot: WorldSnapshot }) {
  const { formation, character, army } = snapshot;
  const { submit, pending, rejection } = useGuardedSubmit();
  const desktop = useDesktop();
  const [notice, setNotice] = useState<string | null>(null);
  const storedDraft = useFormationStore((s) => s.draft);
  const selected = useFormationStore((s) => s.selected);
  const roster = useMemo(() => formationRoster(character, army.units), [character, army.units]);
  const saved = useMemo(() => placementsOf(formation, roster), [formation, roster]);
  const serverKey = JSON.stringify(formation?.cells ?? []);

  // A confirmed formation replaces the draft (after a save, or when another device changed it).
  const first = useRef(true);
  useEffect(() => {
    if (first.current) first.current = false;
    else {
      formationStore.getState().reset();
      setNotice(null);
    }
  }, [serverKey]);

  if (!formation) return null;
  const { grid } = formation;
  const offered = snapshot.available_actions.includes('set_formation');
  const draft = storedDraft ?? saved;
  const dirty = !sameCells(draft, saved);
  const placeable = roster.filter((r) => !r.blocked);
  const selectedUnit = roster.find((r) => r.id === selected);
  const { setDraft, select } = formationStore.getState();
  /** Phone: the zoomed area ends at the last column the server lets the player use. */
  const zoomCols = allowedMaxCol(grid) + 1;

  function onCell(cell: FormationCell) {
    const occupant = unitAt(draft, cell);
    if (selected === null) {
      if (occupant !== undefined) select(occupant);
      return;
    }
    const mover = roster.find((r) => r.id === selected);
    const next = placeUnit(draft, grid, selected, cell);
    if (next !== draft && mover) {
      setNotice(
        occupant !== undefined && occupant !== selected
          ? `${mover.name}의 자리를 바꿨습니다 · ${cellLabel(cell)} (저장 전)`
          : `${mover.name}을(를) ${cellLabel(cell)}에 놓았습니다 (저장 전)`,
      );
    }
    setDraft(next);
    select(null);
  }

  return (
    <section aria-label="진형" className="flex flex-col gap-2 text-sm">
      <h3 className="font-semibold">진형</h3>
      <p role="status" aria-live="polite" className="text-neutral-300">
        {selectedUnit
          ? `${selectedUnit.name} 선택됨 · 놓을 칸을 누르세요.`
          : (notice ??
            `${draft.length}/${placeable.length}명 배치 · 놓지 않은 유닛은 자동 배치됩니다.`)}
      </p>
      {!offered && <p className="text-neutral-400">지금은 진형을 바꿀 수 없습니다(전투 중 등).</p>}
      <div role="group" aria-label="진형에 놓을 유닛" className="flex flex-wrap gap-2">
        {roster.map((r) => {
          const at = cellOf(draft, r.id);
          return (
            <button
              key={r.id}
              type="button"
              aria-pressed={selected === r.id}
              disabled={!offered || pending || !!r.blocked}
              onClick={() => select(selected === r.id ? null : r.id)}
              className={`${button} flex flex-col items-start py-1 ${selected === r.id ? 'border-amber-300 bg-neutral-700' : ''}`}
            >
              <span>
                {r.name}
                {r.isPlayer ? ' (나)' : ''}
              </span>
              <span className="text-xs text-neutral-400">
                {r.blocked ? BLOCKED_LABEL[r.blocked] : at ? cellLabel(at) : '자동 배치'}
              </span>
            </button>
          );
        })}
      </div>
      {desktop ? (
        <FormationGridView
          grid={grid}
          cells={draft}
          roster={roster}
          selected={selected}
          onCell={offered && !pending ? onCell : null}
        />
      ) : (
        <>
          <FieldThumbnail grid={grid} cells={draft} zoomCols={zoomCols} />
          <div
            role="region"
            aria-label="놓을 수 있는 영역(확대)"
            tabIndex={0}
            className="max-h-[min(24rem,55vh)] overflow-y-auto overscroll-contain"
          >
            <FormationGridView
              grid={grid}
              cells={draft}
              roster={roster}
              selected={selected}
              onCell={offered && !pending ? onCell : null}
              zoomCols={zoomCols}
            />
          </div>
        </>
      )}
      <p className="text-xs text-neutral-400">
        빗금 칸은 놓을 수 없습니다. 아군은 왼쪽에서 시작합니다.
      </p>
      {offered && (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            className={button}
            disabled={pending || !dirty}
            onClick={() => submit({ action_id: 'set_formation', formation: { cells: draft } })}
          >
            저장
          </button>
          <button
            type="button"
            className={button}
            disabled={pending || selected === null || cellOf(draft, selected) === undefined}
            onClick={() => {
              if (selected === null) return;
              setDraft(removeUnit(draft, selected));
              setNotice(`${selectedUnit?.name ?? '유닛'}을(를) 칸에서 뺐습니다 (저장 전)`);
              select(null);
            }}
          >
            선택한 유닛 빼기
          </button>
          <button
            type="button"
            className={button}
            disabled={pending || draft.length === 0}
            onClick={() => {
              setDraft([]);
              select(null);
            }}
          >
            자동 배치로 되돌리기
          </button>
          <button
            type="button"
            className={button}
            disabled={pending || !dirty}
            onClick={() => formationStore.getState().reset()}
          >
            변경 취소
          </button>
        </div>
      )}
      {rejection && (
        <p role="alert" className="text-red-400">
          {rejection}
        </p>
      )}
    </section>
  );
}
