/** First-run guide (CLT-376): short cards on the play tab. Pure presentation rules; the server is not involved. */
export interface GuideStep {
  id: string;
  text: string;
}

export const GUIDE_STEPS: readonly GuideStep[] = [
  { id: 'move', text: '지도 탭에서 목적지를 눌러 이동해 보세요.' },
  { id: 'battle', text: '몬스터를 만나면 전투가 시작돼요.' },
  { id: 'bag', text: '얻은 물건은 캐릭터 탭의 가방에서 확인해요.' },
];

/** What one character has done with the guide. `off` = "다시 보지 않기". */
export interface GuideProgress {
  dismissed: readonly string[];
  off: boolean;
}

export const NEW_GUIDE_PROGRESS: GuideProgress = { dismissed: [], off: false };

/** The card to show now (steps in order, one at a time), or null when done or switched off. */
export function currentGuideStep(
  progress: GuideProgress,
): { step: GuideStep; index: number; total: number } | null {
  if (progress.off) return null;
  const index = GUIDE_STEPS.findIndex((s) => !progress.dismissed.includes(s.id));
  const step = GUIDE_STEPS[index];
  return step ? { step, index, total: GUIDE_STEPS.length } : null;
}
