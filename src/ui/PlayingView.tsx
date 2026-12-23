import type { CSSProperties } from 'react';
import { player, usePlayer, type Player } from '../player/playerStore';
import { formatTime } from './format';
import { useArtworkColor } from './artworkColor';
import { AppIcon, ExplicitBadge } from './icons';
import { nav, type Nav } from './nav';
import { SpotifyLink } from './SpotifyLink';

/**
 * The now-playing page of the Music tab (opened by pressing the playback bar): the current cover and title, the
 * position, and every control of the bar plus shuffle, with room to spare for thumbs. For a Spotify song the page takes
 * its colour from the artwork, like the bar (Spotify's guidelines).
 */
export function PlayingView({ p = player, n = nav }: { p?: Player; n?: Nav }) {
  const s = usePlayer(p);
  const track = s.queue[s.index];
  const spotify = track?.provider === 'spotify';
  const artwork = useArtworkColor(spotify ? track?.image : undefined);
  if (!track) return <p className="bard-note">Nothing is playing.</p>;
  return (
    <section
      className={`bard-playing${spotify ? ' bard-playing--spotify' : ''}`}
      style={spotify ? ({ '--bard-bar-bg': artwork } as CSSProperties) : undefined}
      aria-label="Now playing"
    >
      {track.image ? (
        <img className="bard-playing__cover" src={track.image} alt={`Cover of ${track.title}`} />
      ) : (
        <span className="bard-playing__cover bard-playing__cover--empty" aria-hidden="true" />
      )}
      <div className="bard-playing__title">
        <strong>{track.title}</strong>
        <span className={s.error ? 'bard-error' : undefined}>
          {!s.error && track.explicit && <ExplicitBadge />}
          {s.error ?? track.artist}
        </span>
      </div>
      <div className="bard-bar__seek">
        <span className="bard-bar__time">{formatTime(s.position)}</span>
        <input
          type="range"
          aria-label="Position"
          min={0}
          max={s.duration || 0}
          step={1}
          value={Math.min(s.position, s.duration || 0)}
          onChange={(e) => p.seek(Number(e.target.value))}
          style={{ '--seek': `${s.duration ? Math.min(100, (s.position / s.duration) * 100) : 0}%` } as CSSProperties}
        />
        <span className="bard-bar__time">{formatTime(s.duration)}</span>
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
    </section>
  );
}
