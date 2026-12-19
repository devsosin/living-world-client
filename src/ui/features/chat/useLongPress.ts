import { useRef, type PointerEvent } from 'react';

const HOLD_MS = 500;
/** A finger that moves farther than this is scrolling, not holding. */
const MOVE_PX = 10;

/**
 * Long-press (touch/pen/mouse hold) and right-click both call `onTrigger`: the menu of a chat line.
 * Browsers that send `contextmenu` on a long press (Android) and those that do not (iOS) end up the same.
 */
export function useLongPress(onTrigger: () => void) {
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const origin = useRef<{ x: number; y: number } | null>(null);
  const cancel = () => {
    clearTimeout(timer.current);
    origin.current = null;
  };
  return {
    onPointerDown: (e: PointerEvent) => {
      if (e.button > 0) return;
      origin.current = { x: e.clientX, y: e.clientY };
      timer.current = setTimeout(() => {
        origin.current = null;
        onTrigger();
      }, HOLD_MS);
    },
    onPointerMove: (e: PointerEvent) => {
      const o = origin.current;
      if (o && Math.hypot(e.clientX - o.x, e.clientY - o.y) > MOVE_PX) cancel();
    },
    onPointerUp: cancel,
    onPointerCancel: cancel,
    onPointerLeave: cancel,
    onContextMenu: (e: { preventDefault(): void }) => {
      e.preventDefault();
      cancel();
      onTrigger();
    },
  };
}
