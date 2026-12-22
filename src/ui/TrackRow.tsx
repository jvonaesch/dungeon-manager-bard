import { useRef, useState, type HTMLAttributes, type ReactNode, type TouchEvent } from 'react';
import type { Track } from '../player/types';
import { formatTime } from './format';
import { AppIcon, ExplicitBadge } from './icons';
import { useMarquee } from './useMarquee';

/** How far a swipe must go to count, and how far the row follows the finger. */
const SWIPE_DISTANCE = 64;
const SWIPE_MAX = 96;

/** Swiping a row sideways: it follows the finger and, let go past the distance, runs the action of that side. */
function useSwipe(right?: () => void, left?: () => void) {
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
          if (s.horizontal === null && Math.hypot(mx, my) > 8) s.horizontal = Math.abs(mx) > Math.abs(my);
          if (!s.horizontal) return;
          setDx(Math.max(-SWIPE_MAX, Math.min(SWIPE_MAX, mx < 0 && !left ? 0 : mx > 0 && !right ? 0 : mx)));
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
  return { dx, handlers };
}

/** One track as a row: number or play icon, cover, title and artist, optionally the album, and the time on the right. */
export function TrackRow({
  track,
  number,
  current,
  showAlbum = false,
  onPlay,
  trailing,
  className = '',
  rowProps,
  onSwipeRight,
  onSwipeLeft,
}: {
  track: Track;
  number?: number;
  current: boolean;
  showAlbum?: boolean;
  onPlay: () => void;
  /** Something after the time, outside the row's button (a remove button). */
  trailing?: ReactNode;
  className?: string;
  /** Extra attributes of the row, e.g. the drag and drop handlers of the queue. */
  rowProps?: HTMLAttributes<HTMLLIElement>;
  /** A swipe to the right (touch screens), e.g. Add to queue. */
  onSwipeRight?: () => void;
  /** A swipe to the left, e.g. Play next. */
  onSwipeLeft?: () => void;
}) {
  const [scrollTitle, hoverHandlers] = useMarquee<HTMLElement>();
  const swipe = useSwipe(onSwipeRight, onSwipeLeft);
  return (
    <li
      className={`bard-row${showAlbum ? ' bard-row--album' : ''}${number === undefined ? ' bard-row--plain' : ' bard-row--numbered'}${className ? ` ${className}` : ''}`}
      aria-current={current}
      {...rowProps}
      {...swipe.handlers}
    >
      {swipe.dx > 0 && (
        <span className="bard-row__swipe bard-row__swipe--right" aria-hidden="true">
          <AppIcon name="bard.queue-add" />
        </span>
      )}
      {swipe.dx < 0 && (
        <span className="bard-row__swipe bard-row__swipe--left" aria-hidden="true">
          <AppIcon name="bard.queue-next" />
        </span>
      )}
      <button
        type="button"
        className="bard-row__main"
        aria-label={`Play ${track.title}`}
        onClick={onPlay}
        style={swipe.dx ? { transform: `translateX(${swipe.dx}px)`, transition: 'none' } : undefined}
        {...hoverHandlers}
      >
        {number !== undefined && (
          <span className="bard-row__num">
            <span className="bard-row__digit">{number}</span>
            <span className="bard-row__play">
              <AppIcon name="bard.play" />
            </span>
          </span>
        )}
        <span className="bard-row__title">
          {number === undefined && (
            <span className="mana-button bard-panel__play bard-row__hex" aria-hidden="true">
              <AppIcon name="bard.play" />
            </span>
          )}
          <span className="bard-row__cover">
            {track.image ? <img src={track.image} alt="" width={48} height={48} /> : <span className="bard-row__art" />}
          </span>
          <span className="bard-row__text">
            <strong ref={scrollTitle}>{track.title}</strong>
            {(track.artist || track.explicit) && (
              <span>
                {track.explicit && <ExplicitBadge />}
                {track.artist}
              </span>
            )}
          </span>
        </span>
        {showAlbum && <span className="bard-row__album">{track.album}</span>}
        <span className="bard-row__time">{formatTime(track.duration ?? NaN)}</span>
      </button>
      {trailing}
    </li>
  );
}
