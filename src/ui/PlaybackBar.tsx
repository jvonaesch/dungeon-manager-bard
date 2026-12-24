import { useEffect, useState, type CSSProperties } from 'react';
import { openExtensionView } from '@dungeon-manager/host';
import { barVisible, player, usePlayer, type Player } from '../player/playerStore';
import { BARD_VIEW } from '../view';
import { formatTime } from './format';
import { useArtworkColor } from './artworkColor';
import { spaceToggle } from './useSpaceToggle';
import { useMarquee } from './useMarquee';
import { useWidth } from './useWidth';
import { AppIcon, ExplicitBadge } from './icons';
import { nav, useNav, type Nav } from './nav';
import { SpotifyLink } from './SpotifyLink';

/**
 * Widths of the bar's content (CSS pixels) below which it gives things up to leave the title room (phone layout: the
 * track and the right-hand column share what the centred controls leave): the cover, the full Spotify logo (it becomes
 * its round icon) and, when even that is too much, the queue button.
 */
const NO_COVER_BELOW = 420;
const ROUND_LOGO_BELOW = 500;
const NO_QUEUE_BELOW = 345;
/** How long the bar takes to slide out (the CSS animation), in milliseconds. */
const BAR_OUT_MS = 300;

/** Whether the window has the phone layout (the same 700 px breakpoint as the styles). */
function usePhoneLayout(): boolean {
  const query = '(width < 700px)';
  const [phone, setPhone] = useState(() => window.matchMedia?.(query).matches ?? false);
  useEffect(() => {
    const m = window.matchMedia?.(query);
    if (!m) return;
    const on = () => setPhone(m.matches);
    on();
    m.addEventListener('change', on);
    return () => m.removeEventListener('change', on);
  }, []);
  return phone;
}

/**
 * The bar across the bottom of the whole window (a shell slot), shown while a track is loaded (switch it off in the
 * Music tab's settings): the track on the left, controls and position in the middle, queue and volume on the right.
 */
export function PlaybackBar({ p = player, n = nav }: { p?: Player; n?: Nav }) {
  const s = usePlayer(p);
  const { route } = useNav(n);
  const liveTrack = s.queue[s.index];
  // The last song stays shown while the bar slides out.
  const [lastTrack, setLastTrack] = useState(liveTrack);
  if (liveTrack && liveTrack !== lastTrack) setLastTrack(liveTrack);
  const track = liveTrack ?? lastTrack;
  const spotify = track?.provider === 'spotify';
  // Spotify's guidelines: a playing view takes its background from the artwork (Spotify black when that fails).
  const artwork = useArtworkColor(spotify ? track?.image : undefined);
  const [scrollError, errorHover] = useMarquee<HTMLElement>();
  const [barRef, width] = useWidth<HTMLDivElement>();
  // A narrow bar gives up things in turn to leave room for the title: first the cover, then the Spotify wordmark.
  const noCover = width > 0 && width < NO_COVER_BELOW;
  const roundLogo = width > 0 && width < ROUND_LOGO_BELOW;
  const noQueue = width > 0 && width < NO_QUEUE_BELOW;
  // On a phone the now-playing page has all the controls itself, so the bar steps aside while it shows.
  const phone = usePhoneLayout();
  const visible = barVisible(s) && !(phone && route.page === 'playing');
  // Going away: with motion on, the bar slides down before it is removed.
  const [wasVisible, setWasVisible] = useState(visible);
  const [leaving, setLeaving] = useState(false);
  if (wasVisible !== visible) {
    setWasVisible(visible);
    setLeaving(!visible && document.documentElement.dataset.motion === 'full');
  }
  useEffect(() => {
    if (!leaving) return;
    const t = setTimeout(() => setLeaving(false), BAR_OUT_MS);
    return () => clearTimeout(t);
  }, [leaving]);
  // The strip around the bar (the host's, which may add padding under it) is painted like the bar, so the bar reaches the
  // bottom edge of the screen whatever the strip adds below it.
  useEffect(() => {
    if (!visible && !leaving) return;
    const root = document.documentElement;
    root.style.setProperty('--bard-shell-bg', spotify ? artwork : 'var(--color-surface)');
    return () => {
      root.style.removeProperty('--bard-shell-bg');
    };
  }, [visible, leaving, spotify, artwork]);
  const openPlaying = () => {
    if (n.getState().route.page !== 'playing') n.go({ page: 'playing' });
    void openExtensionView('bard', BARD_VIEW);
  };
  if (!visible && !leaving) return null;
  return (
    <div
      ref={barRef}
      className={`bard-bar${spotify ? ' bard-bar--spotify' : ''}${noCover ? ' bard-bar--no-cover' : ''}${visible ? '' : ' bard-bar--out'}`}
      style={spotify ? ({ '--bard-bar-bg': artwork } as CSSProperties) : undefined}
      role="region"
      aria-label="Playback bar"
      onKeyDown={spaceToggle(p)}
      // Pressing the bar (not one of its buttons or sliders) opens the now-playing page of the Music tab.
      onClick={(e) => {
        if ((e.target as HTMLElement).closest('button, input, a')) return;
        openPlaying();
      }}
    >
      <div
        className="bard-bar__track"
        role="button"
        tabIndex={0}
        aria-label="Open now playing"
        onKeyDown={(e) => {
          if (e.key === 'Enter') {
            e.preventDefault();
            openPlaying();
          }
        }}
      >
        {track?.image ? <img src={track.image} alt="" width={48} height={48} /> : <span className="bard-bar__art" />}
        <div className="bard-bar__title">
          <strong>{track?.title ?? 'Nothing playing'}</strong>
          <span
            className={s.error ? 'bard-error' : undefined}
            title={s.error}
            ref={s.error ? scrollError : undefined}
            {...(s.error ? errorHover : {})}
          >
            {!s.error && track?.explicit && <ExplicitBadge />}
            {s.error ?? track?.artist}
          </span>
        </div>
      </div>
      <div className="bard-bar__center">
        <div className="bard-bar__controls">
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
          <button
            type="button"
            className="icon-button bard-hex"
            title="Next"
            aria-label="Next"
            onClick={() => p.next()}
          >
            <AppIcon name="skip-forward" />
          </button>
          <button
            type="button"
            className="icon-button bard-hex"
            title="Stop"
            aria-label="Stop"
            onClick={() => p.stop()}
          >
            <AppIcon name="stop" />
          </button>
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
      </div>
      <div className="bard-bar__side">
        {/* Spotify's guidelines: playing views attribute the content with the logo, linking back to Spotify. */}
        {spotify && <SpotifyLink height={24} cover={artwork} icon={roundLogo} />}
        {!noQueue && (
          <button
            type="button"
            className="icon-button bard-hex bard-bar__queue"
            title="Show queue"
            aria-label="Show queue"
            aria-pressed={route.page === 'queue'}
            onClick={() => {
              n.go({ page: 'queue' });
              void openExtensionView('bard', BARD_VIEW);
            }}
          >
            <AppIcon name="list" />
          </button>
        )}
        <input
          type="range"
          className="bard-bar__volume"
          aria-label="Volume"
          min={0}
          max={1}
          step={0.05}
          value={s.volume}
          onChange={(e) => p.setVolume(Number(e.target.value))}
        />
      </div>
    </div>
  );
}
