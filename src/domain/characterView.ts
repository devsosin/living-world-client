import type { Position } from './character';
import type { GameMap } from './map';
import type { WorldSnapshot } from './snapshot';

export type CharacterStatus = '이동 중' | '조우' | '휴식 중' | '대기';

/** Presentation rule: what the character is doing, from confirmed snapshot fields only. */
export function characterStatus(
  snapshot: Pick<WorldSnapshot, 'movement' | 'encounter' | 'rest'>,
): CharacterStatus {
  if (snapshot.encounter) return '조우';
  if (snapshot.movement) return '이동 중';
  if (snapshot.rest) return '휴식 중';
  return '대기';
}

/** "아르덴 성문", "아르덴 성문 → 북쪽 숲 (이동 중)" or, stopped on a route, "아르덴 성문과 북쪽 숲 사이". Unknown ids fall back to the id. */
export function positionLabel(position: Position, map: GameMap): string {
  const name = (id: string) => map.locations.find((l) => l.id === id)?.name ?? id;
  if (position.type === 'at_node') return name(position.location);
  if (position.type === 'on_path') return '지도 위 이동 중';
  if (position.type === 'at_point') {
    return `지도 위 (${Math.round(position.point.x)}, ${Math.round(position.point.y)})`;
  }
  if (position.type === 'stopped_on_route') {
    return `${name(position.from)}${withJosa(name(position.from))} ${name(position.to)} 사이`;
  }
  return `${name(position.from)} → ${name(position.to)} (이동 중)`;
}

/** Fill ratio 0..1 for a bar; guards a zero or missing max. */
export function ratio(value: number, max: number): number {
  return max > 0 ? Math.min(1, Math.max(0, value / max)) : 0;
}

/** "과" after a Hangul syllable with a final consonant, "와" after one without; "와" otherwise. */
function withJosa(word: string): string {
  const code = (word.codePointAt(word.length - 1) ?? 0) - 0xac00;
  return code >= 0 && code < 11172 && code % 28 !== 0 ? '과' : '와';
}
