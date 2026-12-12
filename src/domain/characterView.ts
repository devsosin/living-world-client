import type { Position } from './character';
import type { GameMap } from './map';
import type { WorldSnapshot } from './snapshot';

export type CharacterStatus = '이동 중' | '조우' | '대기';

/** Presentation rule: what the character is doing, from confirmed snapshot fields only. */
export function characterStatus(
  snapshot: Pick<WorldSnapshot, 'movement' | 'encounter'>,
): CharacterStatus {
  if (snapshot.encounter) return '조우';
  if (snapshot.movement) return '이동 중';
  return '대기';
}

/** "아르덴 성문" or "아르덴 성문 → 북쪽 숲 (이동 중)". Unknown ids fall back to the id. */
export function positionLabel(position: Position, map: GameMap): string {
  const name = (id: string) => map.locations.find((l) => l.id === id)?.name ?? id;
  if (position.type === 'at_node') return name(position.location);
  if (position.type === 'on_path') return '지도 위 이동 중';
  if (position.type === 'at_point') {
    return `지도 위 (${Math.round(position.point.x)}, ${Math.round(position.point.y)})`;
  }
  return `${name(position.from)} → ${name(position.to)} (이동 중)`;
}

/** Fill ratio 0..1 for a bar; guards a zero or missing max. */
export function ratio(value: number, max: number): number {
  return max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
}
