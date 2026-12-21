import { useState } from 'react';
import {
  activeClientId,
  DEFAULT_CLIENT_ID,
  isClientId,
  lastLoginError,
  redirectProblem,
  redirectUri,
  savedClientId,
  setClientId,
  spotifyAuth,
  spotifyLogout,
  startLogin,
} from '../providers/spotify';

/** Spotify's own words for credit, shown wherever Spotify is used (the official logo asset still has to be added). */
function Attribution() {
  return (
    <p className="bard-note">
      Music service by{' '}
      <a href="https://www.spotify.com" target="_blank" rel="noreferrer">
        Spotify
      </a>
      . Spotify is a trademark of Spotify AB.
    </p>
  );
}

/** The Spotify account row: log in (the app's own client ID, or your own as an override), or log out. */
export function SpotifyLogin() {
  const [, refresh] = useState(0);
  const [own, setOwn] = useState(() => (isClientId(savedClientId()) ? savedClientId() : ''));
  const [error, setError] = useState(lastLoginError);
  const uri = redirectUri();
  const problem = redirectProblem(uri);

  if (spotifyAuth() === 'signed-in') {
    return (
      <div className="bard-account">
        <span>Signed in. Playback is not built yet.</span>
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            spotifyLogout();
            refresh((n) => n + 1);
          }}
        >
          Log out
        </button>
        <Attribution />
      </div>
    );
  }
  return (
    <div className="bard-account">
      <button
        type="button"
        className="mana-button"
        disabled={!!problem}
        onClick={() => {
          setError('');
          try {
            setClientId(own);
          } catch (e) {
            return setError((e as Error).message);
          }
          startLogin().catch((e: Error) => setError(e.message));
        }}
      >
        Log in with Spotify
      </button>
      {problem && <p className="bard-error">{problem}</p>}
      {error && <p className="bard-error">{error}</p>}
      <p className="bard-note">
        Until Spotify has approved this app for everyone, only its owner and a few invited users can log in; others see
        an error after signing in.
      </p>
      <details className="bard-note">
        <summary>Use my own Spotify app</summary>
        <input
          className="text-input"
          aria-label="Spotify client ID"
          placeholder={DEFAULT_CLIENT_ID}
          value={own}
          onChange={(e) => setOwn(e.target.value)}
        />
        <p>
          Client ID in use: <code>{own.trim() || activeClientId()}</code>. In your app at{' '}
          <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">
            developer.spotify.com/dashboard
          </a>
          , add this redirect URI: <code>{uri}</code>
        </p>
      </details>
      <Attribution />
    </div>
  );
}
