/** Mock narration in the server's templates (PR #71: particles resolved, 해라체 past tense). */

function hasBatchim(word: string): boolean {
  const code = word.charCodeAt(word.length - 1) - 0xac00;
  return code >= 0 && code <= 11171 && code % 28 !== 0;
}

/** `와`/`과` after `name`. */
export function withParticle(name: string): string {
  return `${name}${hasBatchim(name) ? '과' : '와'}`;
}

/** `으로`/`로` after `place` (ㄹ final takes `로`). */
function toward(place: string): string {
  const code = place.charCodeAt(place.length - 1) - 0xac00;
  const plain = code >= 0 && code <= 11171 && (code % 28 === 0 || code % 28 === 8);
  return `${place}${plain ? '로' : '으로'}`;
}

export const moveStartedText = (place: string): string => `${toward(place)} 향한다.`;
export const moveStoppedText = (place: string): string => `${place}에서 걸음을 멈췄다.`;
export const arrivedText = (place: string): string => `${place}에 도착했다.`;
export const encounterText = (name: string): string => `${withParticle(name)} 마주쳤다.`;

/** `을`/`를` after `name`. */
export function withObject(name: string): string {
  return `${name}${hasBatchim(name) ? '을' : '를'}`;
}

/** `이`/`가` after `name`. */
export function withSubject(name: string): string {
  return `${name}${hasBatchim(name) ? '이' : '가'}`;
}
