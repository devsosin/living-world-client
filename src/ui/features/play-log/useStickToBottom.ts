import { useLayoutEffect, useRef } from 'react';

const NEAR_BOTTOM_PX = 48;

/** Scrolls to the newest entry unless the player scrolled up to read older ones. */
export function useStickToBottom(count: number) {
  const ref = useRef<HTMLDivElement>(null);
  const stuck = useRef(true);
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && stuck.current) el.scrollTop = el.scrollHeight;
  }, [count]);
  const onScroll = () => {
    const el = ref.current;
    if (el) stuck.current = el.scrollHeight - el.scrollTop - el.clientHeight < NEAR_BOTTOM_PX;
  };
  return { ref, onScroll };
}
