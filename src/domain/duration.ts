/** Duration text for a route: "게임 30분" / "게임 1시간 30분". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `게임 ${m}분`;
  return m === 0 ? `게임 ${h}시간` : `게임 ${h}시간 ${m}분`;
}
