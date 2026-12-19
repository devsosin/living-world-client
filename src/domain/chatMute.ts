import type { ChatMute, MuteKind } from './chat';

/** Periods an operator picks for a mute; `null` = until lifted (the only option of a suspension). */
export const MUTE_PERIODS = [
  { label: '1시간', seconds: 3_600 },
  { label: '24시간', seconds: 86_400 },
  { label: '7일', seconds: 604_800 },
  { label: '해제 전까지', seconds: null },
] as const;

export const MUTE_KIND_LABEL: Record<MuteKind, string> = { mute: '음소거', suspend: '채팅 정지' };

/** "음소거 · 24시간 뒤까지" style summary; `now` in Unix ms. */
export function muteSummary(mute: ChatMute, now: number): string {
  const kind = MUTE_KIND_LABEL[mute.kind];
  if (mute.until_ms === null) return `${kind} · 해제 전까지`;
  if (!mute.active || mute.until_ms <= now) return `${kind} · 기간 지남`;
  const minutes = Math.ceil((mute.until_ms - now) / 60_000);
  return minutes >= 120
    ? `${kind} · ${Math.ceil(minutes / 60)}시간 남음`
    : `${kind} · ${minutes}분 남음`;
}
