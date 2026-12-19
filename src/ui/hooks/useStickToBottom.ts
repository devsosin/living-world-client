import { useEffect, useLayoutEffect, useRef } from 'react';

const NEAR_BOTTOM_PX = 48;

/** Scrolls to the newest entry (play log, chat) unless the player scrolled up to read older ones. */
export function useStickToBottom(count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && stuck.current) el.scrollTop = el.scrollHeight;
  }, [count]);
  // The log box can shrink or grow (a highlight card takes room above it): stay on the newest line.
  useEffect(() => {
    const el = ref.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const ro = new ResizeObserver(() => {
      if (stuck.current) el.scrollTop = el.scrollHeight;
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  const onScroll = () => {
    const el = ref.current;
    if (el) stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };
  return { ref, onScroll };
}
