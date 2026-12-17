import { baseStatLabel } from './labels';
import { formatCount } from './numberFormat';
import { PASSIVES } from './statView';
import type { PassiveEntry, TrainingEntry } from './stats';

/** Plain-Korean reason an auto training stopped (`training_progress.stopped`); unknown codes get a neutral line. */
export function stopReasonText(stopped: string): string {
  switch (stopped) {
    case 'manual':
      return '직접 멈췄다.';
    case 'stamina_empty':
      return '스태미나가 바닥나서 멈췄다.';
    case 'left_settlement':
      return '정착지를 떠나서 멈췄다.';
    case 'disconnected':
      return '접속이 30초 넘게 끊겨서 멈췄다.';
    case 'stat_capped':
      return '스탯이 지금 레벨의 수련 상한에 닿아서 멈췄다.';
    case 'day_cap':
      return '오늘 얻을 수 있는 수련 +1 을 다 얻어서 멈췄다.';
    case 'battle_started':
      return '전투가 시작되어 멈췄다.';
    case 'moving':
      return '이동을 시작해서 멈췄다.';
    case 'resting':
      return '휴식을 시작해서 멈췄다.';
    case 'weapon_changed':
      return '무기를 바꿔서 멈췄다.';
    default:
      return '수련이 멈췄다.';
  }
}

/** "타격 42번 · 힘 +1, 지능 +1" (or "아직 오른 스탯 없음"): the summary of an auto training so far. */
export function trainingSummaryText(hits: number, gained: readonly string[]): string {
  const got =
    gained.length > 0
      ? gained.map((s) => `${baseStatLabel(s)} +1`).join(', ')
      : '아직 오른 스탯 없음';
  return `타격 ${formatCount(hits)}번 · ${got}`;
}

/** Passive tiers run 1..5 (단련 단계). */
export const PASSIVE_MAX_LEVEL = 5;

/** Fill of the bar toward the next +1, 0..1. `progress`/`next_at` share an arbitrary unit: only the ratio means something. */
export function trainingRatio(t: Pick<TrainingEntry, 'progress' | 'next_at'>): number {
  if (!(t.next_at > 0)) return 0;
  return Math.min(1, Math.max(0, t.progress / t.next_at));
}

/** Whole-percent text of {@link trainingRatio}; never "100%" before the server grants the point. */
export function trainingPercent(t: Pick<TrainingEntry, 'progress' | 'next_at'>): number {
  return Math.min(99, Math.floor(trainingRatio(t) * 100));
}

/** "수련 +1 / 상한 3 · 오늘 남은 횟수 1": the caps in plain words. */
export function trainingCapText(t: TrainingEntry): string {
  return `수련 +${formatCount(t.gained)} / 상한 ${formatCount(t.cap)} · 오늘 남은 횟수 ${formatCount(t.daily_left)}`;
}

/** Why a stat gains no more right now; `null` while the bar can still pay out. */
export function trainingBlock(t: TrainingEntry): string | null {
  if (t.gained >= t.cap) {
    return `${baseStatLabel(t.stat)} 수련은 지금 레벨의 상한에 닿았다. 상한은 레벨 10마다 1씩 늘어난다(최대 8).`;
  }
  if (t.daily_left < 1) return '오늘 얻을 수 있는 수련 +1 은 이미 얻었다. 내일 다시 쌓인다.';
  return null;
}

/** "걷기 2단계" */
export function passiveLabel(p: Pick<PassiveEntry, 'id'>): string {
  return Object.hasOwn(PASSIVES, p.id) ? PASSIVES[p.id]! : '활동';
}

/** "640 / 1,800" toward the next tier, or "최고 단계" at the top (no `next_at`). */
export function passiveProgressText(p: PassiveEntry): string {
  if (p.next_at === undefined) return `최고 단계 · ${formatCount(p.progress)}`;
  return `${formatCount(p.progress)} / ${formatCount(p.next_at)}`;
}

/** Fill toward the next tier, 0..1 (1 at the top). */
export function passiveRatio(p: PassiveEntry): number {
  if (p.next_at === undefined || !(p.next_at > 0)) return 1;
  return Math.min(1, Math.max(0, p.progress / p.next_at));
}
