import { useSyncExternalStore } from 'react';

/** Tailwind `lg` breakpoint: where the phone bottom tabs give way to the two-column desktop layout. */
const QUERY = '(min-width: 64rem)';

function subscribe(onChange: () => void) {
  if (typeof matchMedia !== 'function') return () => {};
  const mql = matchMedia(QUERY);
  mql.addEventListener('change', onChange);
  return () => mql.removeEventListener('change', onChange);
}

const read = () => (typeof matchMedia === 'function' ? matchMedia(QUERY).matches : true);

/** True from `lg` up. Lets a panel that has a phone place and a desktop place mount in only one of them. */
export function useDesktop(): boolean {
  return useSyncExternalStore(subscribe, read, () => true);
}
