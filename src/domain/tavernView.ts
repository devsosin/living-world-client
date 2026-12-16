import type { Tavern, TavernCandidate } from './places';

/** Korean reason shown beside a disabled 고용 button. The server picked `blocked`; this only words it. */
export function blockedReason(
  c: Pick<TavernCandidate, 'blocked' | 'required_level'>,
): string | null {
  switch (c.blocked) {
    case undefined:
      return null;
    case 'level_too_low':
      return `레벨 ${c.required_level}부터 고용할 수 있어요`;
    case 'squad_full':
      return '지휘 슬롯이 가득 찼어요';
    case 'not_enough_gold':
      return '골드가 모자라요';
  }
}

export interface CandidateRow extends TavernCandidate {
  /** Null when recruitable. */
  reason: string | null;
}

export function candidateRows(tavern: Tavern): CandidateRow[] {
  return tavern.candidates.map((c) => ({ ...c, reason: blockedReason(c) }));
}
