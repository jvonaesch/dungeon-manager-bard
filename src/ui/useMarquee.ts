import { useCallback, useEffect, useRef } from 'react';

const SPEED = 50; // px per second
const PAUSE = 700; // ms at each end

/**
 * Scrolls a name that doesn't fit all the way through to its end and back while the pointer is over its panel (or
 * the panel has focus). It moves the element's own `scrollLeft`, so it always ends exactly at the true end, however
 * the width changes meanwhile (the play button sliding in). `is-scrolling` is set while it moves, to drop the
 * ellipsis. Not with reduced motion.
 */
export function useMarquee<T extends HTMLElement>() {
  const element = useRef<T | null>(null);
  const frame = useRef(0);
  const attach = useCallback((el: T | null) => {
    element.current = el;
  }, []);

  const stop = useCallback(() => {
    cancelAnimationFrame(frame.current);
    frame.current = 0;
    const el = element.current;
    if (!el) return;
    el.scrollLeft = 0;
    el.classList.remove('is-scrolling');
  }, []);

  const start = useCallback(() => {
    if (frame.current || window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    let last = performance.now();
    let pos = 0;
    let dir = 1;
    let wait = PAUSE;
    const tick = (now: number) => {
      const el = element.current;
      if (!el) return;
      const dt = Math.min(now - last, 100);
      last = now;
      const max = el.scrollWidth - el.clientWidth;
      if (max <= 1) {
        el.classList.remove('is-scrolling');
        el.scrollLeft = 0;
      } else {
        el.classList.add('is-scrolling');
        if (wait > 0) wait -= dt;
        else {
          pos += (dir * dt * SPEED) / 1000;
          if (pos >= max) [pos, dir, wait] = [max, -1, PAUSE];
          else if (pos <= 0) [pos, dir, wait] = [0, 1, PAUSE];
        }
        el.scrollLeft = Math.min(pos, max);
      }
      frame.current = requestAnimationFrame(tick);
    };
    frame.current = requestAnimationFrame(tick);
  }, []);

  useEffect(() => stop, [stop]);
  return [attach, { onMouseEnter: start, onMouseLeave: stop, onFocus: start, onBlur: stop }] as const;
}
