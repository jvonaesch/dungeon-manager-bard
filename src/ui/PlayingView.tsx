import type { CSSProperties } from 'react';
import type { Track } from '../player/types';
import { player, usePlayer, type Player } from '../player/playerStore';
import { formatTime } from './format';
import { useArtworkColor } from './artworkColor';
import { AppIcon, ExplicitBadge } from './icons';
import { nav, type Nav } from './nav';
import { useSwipe } from './useSwipe';
import { SpotifyLink } from './SpotifyLink';

/** The cover, title and artist of a song: the top of the card (also the face that flips in while swiping). */
function CardHead({ track, error, label }: { track: Track; error?: string; label?: boolean }) {
  return (
    <>
      {track.image ? (
        <img className="bard-playing__cover" src={track.image} alt={label ? `Cover of ${track.title}` : ''} />
      ) : (
        <span className="bard-playing__cover bard-playing__cover--empty" aria-hidden="true" />
      )}
      <div className="bard-playing__title">
        <strong>{track.title}</strong>
        <span className={error ? 'bard-error' : undefined}>
          {!error && track.explicit && <ExplicitBadge />}
          {error ?? track.artist}
        </span>
      </div>
    </>
  );
}

type PlayerView = ReturnType<typeof usePlayer>;

/**
 * One card of the page: a song's cover, title, position and controls. The live card is the song that plays; while
 * swiping, the card of the neighbouring song is drawn the same way (with what it will show when it starts: the start
 * of the song, the controls as they are now), so the card that turns in is what the page becomes, with no jump.
 */
function Card({ p, n, s, track, live }: { p: Player; n: Nav; s: PlayerView; track: Track; live: boolean }) {
  const spotify = track.provider === 'spotify';
  const artwork = useArtworkColor(spotify ? track.image : undefined);
  const error = live ? s.error : undefined;
  const position = live ? s.position : 0;
  const duration = live ? s.duration : (track.duration ?? 0);
  return (
    <div
      className={`bard-playing__slide${live ? '' : ' bard-playing__slide--preview'}${spotify ? ' bard-playing--spotify' : ''}`}
      style={spotify ? ({ '--bard-bar-bg': artwork } as CSSProperties) : undefined}
      aria-hidden={live ? undefined : true}
      inert={live ? undefined : true}
    >
      <CardHead track={track} error={error} label={live} />
      <div className="bard-bar__seek">
        <span className="bard-bar__time">{formatTime(position)}</span>
        <input
          type="range"
          aria-label="Position"
          min={0}
          max={duration || 0}
          step={1}
          value={Math.min(position, duration || 0)}
          onChange={(e) => p.seek(Number(e.target.value))}
          style={{ '--seek': `${duration ? Math.min(100, (position / duration) * 100) : 0}%` } as CSSProperties}
        />
        <span className="bard-bar__time">{formatTime(duration)}</span>
      </div>
      <div className="bard-playing__controls">
        <button
          type="button"
          className="icon-button bard-hex"
          title={s.shuffle ? 'Shuffle: on' : 'Shuffle: off'}
          aria-label="Shuffle"
          aria-pressed={s.shuffle}
          onClick={() => p.toggleShuffle()}
        >
          <AppIcon name={s.shuffle ? 'bard.shuffle' : 'bard.shuffle-off'} />
        </button>
        <button
          type="button"
          className="icon-button bard-hex"
          title="Previous"
          aria-label="Previous"
          onClick={() => p.previous()}
        >
          <AppIcon name="skip-back" />
        </button>
        <button
          type="button"
          className="mana-button bard-bar__play"
          title={s.playing ? 'Pause' : 'Play'}
          aria-label={s.playing ? 'Pause' : 'Play'}
          onClick={() => p.toggle()}
        >
          <AppIcon name={s.playing ? 'bard.pause' : 'bard.play'} />
        </button>
        <button type="button" className="icon-button bard-hex" title="Next" aria-label="Next" onClick={() => p.next()}>
          <AppIcon name="skip-forward" />
        </button>
        <button
          type="button"
          className="icon-button bard-hex"
          title={`Repeat: ${s.repeat}`}
          aria-label={`Repeat: ${s.repeat}`}
          aria-pressed={s.repeat !== 'off'}
          onClick={() => p.cycleRepeat()}
        >
          <AppIcon name="bard.repeat" />
          {s.repeat === 'one' && <sup>1</sup>}
        </button>
      </div>
      <div className="bard-playing__extras">
        <button type="button" className="icon-button bard-hex" title="Stop" aria-label="Stop" onClick={() => p.stop()}>
          <AppIcon name="stop" />
        </button>
        <input
          type="range"
          className="bard-playing__volume"
          aria-label="Volume"
          min={0}
          max={1}
          step={0.05}
          value={s.volume}
          onChange={(e) => p.setVolume(Number(e.target.value))}
        />
        <button
          type="button"
          className="icon-button bard-hex"
          title="Show queue"
          aria-label="Show queue"
          onClick={() => n.go({ page: 'queue' })}
        >
          <AppIcon name="list" />
        </button>
      </div>
      {spotify && <SpotifyLink height={24} cover={artwork} />}
    </div>
  );
}

/**
 * The now-playing page of the Music tab (opened by pressing the playback bar): the current cover and title, the
 * position, and every control of the bar plus shuffle, with room to spare for thumbs. For a Spotify song the page takes
 * its colour from the artwork, like the bar (Spotify's guidelines). The whole card swipes (not its sliders): right skips
 * to the next song, left plays the one before again; the neighbouring song's card turns in as the finger moves.
 */
export function PlayingView({ p = player, n = nav }: { p?: Player; n?: Nav }) {
  const s = usePlayer(p);
  const track = s.queue[s.index];
  const swipe = useSwipe(
    () => p.next(),
    () => p.previousTrack(),
    'input',
  );
  // The song a swipe leads to: the next one (the first again when repeating the list), or the one before.
  const dir = swipe.dx > 0 ? 1 : -1;
  const neighbour = swipe.dx
    ? dir > 0
      ? (s.queue[s.index + 1] ?? (s.repeat === 'all' ? s.queue[0] : undefined))
      : s.queue[s.index - 1]
    : undefined;
  // The page turns towards the side the finger moves: the card swings away and the neighbour swings in from behind.
  const angle = swipe.progress * 90;
  if (!track) return <p className="bard-note">Nothing is playing.</p>;
  return (
    <section className="bard-playing" aria-label="Now playing" {...swipe.handlers}>
      {swipe.dx !== 0 && !neighbour && (
        <span
          className={`bard-playing__swipe bard-playing__swipe--${dir > 0 ? 'right' : 'left'}`}
          aria-hidden="true"
          style={{ '--swipe': swipe.progress } as CSSProperties}
        >
          <AppIcon name={dir > 0 ? 'skip-forward' : 'skip-back'} size={28} />
        </span>
      )}
      {neighbour && (
        <div className="bard-playing__turn" style={{ transform: `rotateY(${-dir * (angle - 90)}deg)` }}>
          <Card p={p} n={n} s={s} track={neighbour} live={false} />
        </div>
      )}
      <div
        className="bard-playing__turn"
        style={
          swipe.dx
            ? neighbour
              ? { transform: `rotateY(${-dir * angle}deg)`, transition: 'none' }
              : { transform: `translateX(${swipe.dx}px)`, transition: 'none' }
            : undefined
        }
      >
        <Card p={p} n={n} s={s} track={track} live />
      </div>
    </section>
  );
}
