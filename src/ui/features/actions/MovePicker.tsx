import { moveOptions } from '@/domain/actionView';
import type { WorldSnapshot } from '@/domain/snapshot';
import { TargetPicker } from './TargetPicker';

interface Props {
  snapshot: WorldSnapshot;
  disabled: boolean;
  onPick(locationId: string): void;
  onClose(): void;
}

/** Destination choice. The map pins are read-only; the move is confirmed here. */
export function MovePicker({ snapshot, disabled, onPick, onClose }: Props) {
  const options = moveOptions(snapshot).map((o) => ({
    id: o.id,
    label: `${o.name} (${o.minutes}분)`,
  }));
  return (
    <TargetPicker
      title="어디로 갈까요?"
      options={options}
      emptyText="갈 수 있는 길이 없습니다."
      disabled={disabled}
      onPick={onPick}
      onClose={onClose}
    />
  );
}
