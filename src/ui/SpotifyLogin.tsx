import { useState } from 'react';
import { hasConsented, setConsent } from '../providers/consent';
import { disconnectSpotify } from '../providers/disconnect';
import { Legal } from './Legal';
import {
  activeClientId,
  DEFAULT_CLIENT_ID,
  isClientId,
  lastLoginError,
  missingScopes,
  redirectProblem,
  plannedRedirectUri,
  savedClientId,
  setClientId,
  spotifyAuth,
  startLogin,
} from '../providers/spotify';
import { useSpotifyAuth } from './useAuth';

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
export function SpotifyLogin({ onChange }: { onChange?: () => void }) {
  const [, refresh] = useState(0);
  useSpotifyAuth();
  const [own, setOwn] = useState(() => (isClientId(savedClientId()) ? savedClientId() : ''));
  const [error, setError] = useState(lastLoginError);
  const [agreed, setAgreed] = useState(() => hasConsented());
  const uri = plannedRedirectUri();
  const problem = redirectProblem(uri);

  if (spotifyAuth() === 'signed-in') {
    const outdated = missingScopes().length > 0;
    return (
      <div className="bard-account">
        <span>{outdated ? 'Signed in, but Bard needs more permissions (library, playback).' : 'Signed in.'}</span>
        {outdated && (
          <button
            type="button"
            className="mana-button"
            onClick={() => void startLogin().catch((e: Error) => setError(e.message))}
          >
            Log in again
          </button>
        )}
        {error && <p className="bard-error">{error}</p>}
        <p className="bard-note">Playing music in the app needs Spotify Premium.</p>
        <button
          type="button"
          className="secondary-button"
          onClick={() => {
            disconnectSpotify();
            onChange?.();
            refresh((n) => n + 1);
          }}
        >
          Log out
        </button>
        <p className="bard-note">
          Logging out deletes everything Bard kept from your Spotify account (login, playback device, pins, folder
          contents). You can also remove Bard&apos;s access at{' '}
          <a href="https://www.spotify.com/account/apps/" target="_blank" rel="noreferrer">
            spotify.com/account/apps
          </a>
          .
        </p>
        <Attribution />
      </div>
    );
  }
  return (
    <div className="bard-account">
      <details className="bard-note">
        <summary>Terms of use and privacy notice</summary>
        <Legal />
      </details>
      <label className="bard-setting">
        <input
          type="checkbox"
          checked={agreed}
          onChange={(e) => {
            setAgreed(e.target.checked);
            setConsent(e.target.checked);
          }}
        />
        <span>I have read and accept the terms of use and the privacy notice</span>
      </label>
      <button
        type="button"
        className="mana-button"
        disabled={!!problem || !agreed}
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
        <summary>Use my own Spotify client ID</summary>
        <p>
          Until Spotify has approved Bard for everyone, you can log in with your own Spotify app instead. Leave the box
          empty to use Bard&apos;s own (<code>{DEFAULT_CLIENT_ID}</code>).
        </p>
        <ol>
          <li>
            Open{' '}
            <a href="https://developer.spotify.com/dashboard" target="_blank" rel="noreferrer">
              developer.spotify.com/dashboard
            </a>{' '}
            and choose <em>Create app</em> (any name; the app owner needs Spotify Premium to play music).
          </li>
          <li>
            Under <em>Redirect URIs</em> add exactly this address: <code>{uri}</code>
          </li>
          <li>
            Under <em>APIs used</em> tick <em>Web API</em>, save, then copy the <em>Client ID</em> from the app&apos;s
            settings into the box below. Never enter a client secret: Bard does not use one.
          </li>
          <li>
            Others can log in only when you add their Spotify account (name and email) under <em>User management</em>{' '}
            (up to 5 people).
          </li>
        </ol>
        <input
          className="text-input"
          aria-label="Spotify client ID"
          placeholder={DEFAULT_CLIENT_ID}
          value={own}
          onChange={(e) => setOwn(e.target.value)}
        />
        <p>
          Client ID in use: <code>{isClientId(own) ? own.trim() : activeClientId()}</code>
        </p>
      </details>
      <Attribution />
    </div>
  );
}
