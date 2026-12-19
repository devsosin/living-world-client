import { useCallback, useSyncExternalStore } from 'react';

/** Tailwind `lg` breakpoint: where the phone bottom tabs give way to the two-column desktop layout. */
const DESKTOP = '(min-width: 64rem)';
/** Tailwind `wide` breakpoint (`--breakpoint-wide`): the reference panels are stacked, no tabs. */
const WIDE = '(min-width: 106.25rem)';

function useMediaQuery(query: string, server: boolean): boolean {
  const subscribe = useCallback(
    (onChange: () => void) => {
      if (typeof matchMedia !== 'function') return () => {};
      const mql = matchMedia(query);
      mql.addEventListener('change', onChange);
      return () => mql.removeEventListener('change', onChange);
    },
    [query],
  );
  return useSyncExternalStore(
    subscribe,
    () => (typeof matchMedia === 'function' ? matchMedia(query).matches : server),
    () => server,
  );
}

/** True from `lg` up. Lets a panel that has a phone place and a desktop place mount in only one of them. */
export const useDesktop = (): boolean => useMediaQuery(DESKTOP, true);

/** True from `wide` up (all reference panels on screen at once). */
export const useWide = (): boolean => useMediaQuery(WIDE, false);
