import { useId, useState, type ReactNode, type SubmitEvent } from 'react';

/** What the operator typed, as the server takes it; `undefined` = no filter. */
export interface CommonFilters {
  characterId?: number;
  fromMs?: number;
  toMs?: number;
}

interface Draft {
  character: string;
  from: string;
  to: string;
  extra: string;
}

const EMPTY: Draft = { character: '', from: '', to: '', extra: '' };

const inputClass = 'min-h-11 rounded border border-neutral-600 bg-neutral-900 px-2 text-sm';

function field(label: string, id: string, input: ReactNode) {
  return (
    <div className="flex flex-col gap-1">
      <label htmlFor={id} className="text-xs text-neutral-300">
        {label}
      </label>
      {input}
    </div>
  );
}

/**
 * Filter form of a log list: character number, an extra field (action / kind) and a time range
 * (browser time zone; `to` is exclusive). Nothing is queried while typing; 적용 sends the whole set.
 */
export function OpsFilters<F extends CommonFilters>({
  label,
  extra,
  applied,
  onApply,
  build,
}: {
  label: string;
  /** The extra control: gets the draft value and its change handler. */
  extra: (props: { id: string; value: string; onChange: (v: string) => void }) => {
    title: string;
    node: ReactNode;
  };
  applied: F;
  onApply: (filters: F) => void;
  /** Maps the extra field's value into the filters. */
  build: (common: CommonFilters, extra: string) => F;
}) {
  const [draft, setDraft] = useState<Draft>(EMPTY);
  const [error, setError] = useState<string | null>(null);
  const ids = [useId(), useId(), useId(), useId()] as const;
  const set = (patch: Partial<Draft>) => setDraft((d) => ({ ...d, ...patch }));
  const control = extra({ id: ids[3], value: draft.extra, onChange: (v) => set({ extra: v }) });

  function submit(e: SubmitEvent<HTMLFormElement>) {
    e.preventDefault();
    const character = draft.character.trim();
    const characterId = character === '' ? undefined : Number(character);
    if (characterId !== undefined && !(Number.isInteger(characterId) && characterId > 0)) {
      setError('캐릭터 번호는 양의 정수다.');
      return;
    }
    const fromMs = draft.from ? new Date(draft.from).getTime() : undefined;
    const toMs = draft.to ? new Date(draft.to).getTime() : undefined;
    if (fromMs !== undefined && toMs !== undefined && toMs <= fromMs) {
      setError('끝 시각이 시작 시각보다 늦어야 한다.');
      return;
    }
    setError(null);
    onApply(build({ characterId, fromMs, toMs }, draft.extra));
  }

  function reset() {
    setDraft(EMPTY);
    setError(null);
    onApply(build({}, ''));
  }

  const active = Object.values(applied).some((v) => v !== undefined);
  return (
    <form
      onSubmit={submit}
      aria-label={label}
      className="flex flex-wrap items-end gap-2 rounded border border-neutral-700 p-2"
    >
      {field(
        '캐릭터 번호',
        ids[0],
        <input
          id={ids[0]}
          inputMode="numeric"
          value={draft.character}
          onChange={(e) => set({ character: e.target.value })}
          className={`${inputClass} w-24`}
        />,
      )}
      {field(control.title, ids[3], control.node)}
      {field(
        '시작 (브라우저 시간대)',
        ids[1],
        <input
          id={ids[1]}
          type="datetime-local"
          value={draft.from}
          onChange={(e) => set({ from: e.target.value })}
          className={inputClass}
        />,
      )}
      {field(
        '끝 (미포함)',
        ids[2],
        <input
          id={ids[2]}
          type="datetime-local"
          value={draft.to}
          onChange={(e) => set({ to: e.target.value })}
          className={inputClass}
        />,
      )}
      <button type="submit" className="min-h-11 rounded bg-neutral-700 px-4 text-sm font-semibold">
        적용
      </button>
      {active ? (
        <button
          type="button"
          onClick={reset}
          className="min-h-11 rounded border border-neutral-600 px-3 text-sm"
        >
          필터 지우기
        </button>
      ) : null}
      {error ? (
        <p role="alert" className="w-full text-sm text-red-300">
          {error}
        </p>
      ) : null}
    </form>
  );
}

export { inputClass as filterInputClass };
