import type { ReactNode } from 'react';

export interface TargetOption {
  id: string;
  label: string;
}

interface Props {
  title: string;
  options: TargetOption[];
  emptyText: string;
  disabled: boolean;
  onPick(id: string): void;
  onClose(): void;
  children?: ReactNode;
}

/** Choose the target of an action; picking one sends it, closing sends nothing. */
export function TargetPicker({ title, options, emptyText, disabled, onPick, onClose }: Props) {
  return (
    <div role="group" aria-label={title} className="flex flex-wrap items-center gap-2">
      <span className="text-sm text-neutral-300">{title}</span>
      {options.length === 0 && <span className="text-sm text-neutral-500">{emptyText}</span>}
      {options.map((o) => (
        <button
          key={o.id}
          type="button"
          disabled={disabled}
          onClick={() => onPick(o.id)}
          className="min-h-11 rounded border border-neutral-500 px-3 text-sm hover:bg-neutral-700 disabled:opacity-50"
        >
          {o.label}
        </button>
      ))}
      <button
        type="button"
        onClick={onClose}
        className="min-h-11 rounded px-3 text-sm text-neutral-400 hover:bg-neutral-800"
      >
        닫기
      </button>
    </div>
  );
}
