import { useRef, useState, type TouchEvent } from 'react';

/** How far a swipe must go to count, and how far the swiped thing follows the finger. */
export const SWIPE_DISTANCE = 64;
const SWIPE_MAX = 96;
/** The first movement that decides sideways or not; the swipe starts from zero after it, so nothing jumps. */
const SWIPE_SLOP = 8;

/**
 * Swiping something sideways (touch screens): it follows the finger and, let go past the distance, runs the action of
 * that side. Up and down stays the page scrolling. `progress` (0 to 1) says how far the swipe is towards counting, for
 * the icon that grows in from the side. A touch that starts on an element matching `ignore` (a slider) is not a swipe. `max` is how far the thing may follow the finger.
 */
export function useSwipe(right?: () => void, left?: () => void, ignore?: string, max = SWIPE_MAX) {
  const start = useRef<{ x: number; y: number; horizontal: boolean | null } | null>(null);
  const [dx, setDx] = useState(0);
  const enabled = !!(right || left);
  const reset = () => {
    start.current = null;
    setDx(0);
  };
  const handlers = enabled
    ? {
        onTouchStart: (e: TouchEvent) => {
          if (ignore && (e.target as HTMLElement).closest?.(ignore)) return;
          const t = e.touches[0];
          start.current = { x: t.clientX, y: t.clientY, horizontal: null };
        },
        onTouchMove: (e: TouchEvent) => {
          const s = start.current;
          if (!s) return;
          const t = e.touches[0];
          const mx = t.clientX - s.x;
          const my = t.clientY - s.y;
          // The first movement decides: sideways is a swipe, up and down is the page scrolling.
          if (s.horizontal === null && Math.hypot(mx, my) > SWIPE_SLOP) s.horizontal = Math.abs(mx) > Math.abs(my);
          if (!s.horizontal) return;
          const moved = Math.sign(mx) * Math.max(0, Math.abs(mx) - SWIPE_SLOP);
          setDx(Math.max(-max, Math.min(max, moved < 0 && !left ? 0 : moved > 0 && !right ? 0 : moved)));
        },
        onTouchEnd: () => {
          if (start.current?.horizontal) {
            if (dx >= SWIPE_DISTANCE) right?.();
            else if (dx <= -SWIPE_DISTANCE) left?.();
          }
          reset();
        },
        onTouchCancel: reset,
      }
    : {};
  return { dx, progress: Math.min(1, Math.abs(dx) / SWIPE_DISTANCE), handlers };
}
