/** Duration text for a route: "게임 30분" / "게임 1시간 30분". */
export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `게임 ${m}분`;
  return m === 0 ? `게임 ${h}시간` : `게임 ${h}시간 ${m}분`;
}

/** Travel time from the server's seconds, rounded to whole minutes (at least 1). */
export function formatTravelSeconds(seconds: number): string {
  return formatDuration(Math.max(1, Math.round(seconds / 60)));
}

/** Distance with one decimal ("8.7 km"); the server sends raw floats such as 8.666666666666671. */
export function formatDistanceKm(km: number): string {
  return `${(Math.round(km * 10) / 10).toFixed(1)} km`;
}
