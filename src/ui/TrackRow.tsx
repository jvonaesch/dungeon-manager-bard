import type { HTMLAttributes, ReactNode } from 'react';
import type { Track } from '../player/types';
import { formatTime } from './format';
import { AppIcon, ExplicitBadge } from './icons';
import { useMarquee } from './useMarquee';
import { useSwipe } from './useSwipe';
import { SwipeReveal } from './SwipeReveal';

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
      {swipe.dx !== 0 && (
        <SwipeReveal
          dx={swipe.dx}
          progress={swipe.progress}
          icon={swipe.dx > 0 ? 'bard.queue-add' : 'bard.queue-next'}
        />
      )}
      <div
        className={`bard-row__slide${swipe.dx ? ' bard-row__slide--swiping' : ''}`}
        style={swipe.dx ? { transform: `translateX(${swipe.dx}px)`, transition: 'none' } : undefined}
      >
        <button
          type="button"
          className="bard-row__main"
          aria-label={`Play ${track.title}`}
          onClick={onPlay}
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
              {track.image ? (
                <img src={track.image} alt="" width={48} height={48} />
              ) : (
                <span className="bard-row__art" />
              )}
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
      </div>
    </li>
  );
}
