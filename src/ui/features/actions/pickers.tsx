import type { WorldSnapshot } from '@/domain/snapshot';
import { TargetPicker } from './TargetPicker';

interface Props {
  snapshot: WorldSnapshot;
  disabled: boolean;
  onPick(id: string): void;
  onClose(): void;
}

export function ReleasePicker({ snapshot, disabled, onPick, onClose }: Props) {
  const options = snapshot.army.units.map((u) => ({ id: String(u.id), label: u.name }));
  return (
    <TargetPicker
      title="누구를 방생할까요?"
      options={options}
      emptyText="부대원이 없습니다."
      disabled={disabled}
      onPick={onPick}
      onClose={onClose}
    />
  );
}
