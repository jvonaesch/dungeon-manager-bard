import type { CSSProperties } from 'react';
import { spotifyScheme } from './artworkColor';
import { SpotifyIcon, SpotifyLogo } from './icons';
import { openSpotify, SPOTIFY_WEB } from './openSpotify';

/**
 * The Spotify logo as a link: opens the Spotify app when there is one, otherwise the website. With `label` it is a button
 * that says OPEN SPOTIFY (one of the texts Spotify's design guidelines allow for a link to an installed app) next to
 * just the round icon, without the wordmark.
 */
export function SpotifyLink({
  height,
  label = false,
  icon = false,
  cover,
}: {
  height?: number;
  label?: boolean;
  /** Only the round icon, as a round button (for narrow places). */
  icon?: boolean;
  /** The colour the pill sits on: Spotify black with white, flipped to white with black when it is bright. */
  cover?: string;
}) {
  const scheme = cover ? spotifyScheme(cover) : undefined;
  return (
    <a
      className={`bard-spotify-link${label ? ' bard-spotify-link--label' : ''}${icon ? ' bard-spotify-link--icon' : ''}`}
      href={SPOTIFY_WEB}
      target="_blank"
      rel="noopener noreferrer"
      title="Open Spotify"
      style={scheme ? ({ '--spotify-bg': scheme.bg, '--spotify-fg': scheme.fg } as CSSProperties) : undefined}
      onClick={(e) => {
        e.preventDefault();
        openSpotify();
      }}
    >
      {label && <span className="bard-spotify-link__text">Open Spotify</span>}
      {label || icon ? <SpotifyIcon height={height} /> : <SpotifyLogo height={height} />}
    </a>
  );
}
