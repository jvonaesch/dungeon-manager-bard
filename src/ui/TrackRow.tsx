import type { CSSProperties, HTMLAttributes, ReactNode } from 'react';
import type { Track } from '../player/types';
import { formatTime } from './format';
import { AppIcon, ExplicitBadge } from './icons';
import { useMarquee } from './useMarquee';
import { useSwipe } from './useSwipe';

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
        <span
          className="bard-row__swipe bard-row__swipe--right"
          aria-hidden="true"
          style={{ '--swipe': swipe.progress } as CSSProperties}
        >
          <AppIcon name="bard.queue-add" />
        </span>
      )}
      {swipe.dx < 0 && (
        <span
          className="bard-row__swipe bard-row__swipe--left"
          aria-hidden="true"
          style={{ '--swipe': swipe.progress } as CSSProperties}
        >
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
