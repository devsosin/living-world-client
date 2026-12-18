import { PASSIVES } from './statView';
import type { PassiveEntry } from './stats';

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
    case 'window_closed':
      return '이 곳에서 더 익힐 수 있는 때가 지나서 멈췄다.';
    case 'hidden_capped':
      return '오늘은 더 익히기 어려워서 멈췄다.';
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

/** Passive tiers run 1..5 (단련 단계). */
export const PASSIVE_MAX_LEVEL = 5;

/** "걷기", "맷집", "검 숙련": the name of a 단련; unknown ids read as "활동". */
export function passiveLabel(p: Pick<PassiveEntry, 'id'>): string {
  return Object.hasOwn(PASSIVES, p.id) ? PASSIVES[p.id]! : '활동';
}
