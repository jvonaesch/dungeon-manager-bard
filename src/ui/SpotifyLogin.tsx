import { useState } from 'react';
import { redirectUri, savedClientId, spotifyAuth, spotifyLogout, startLogin } from '../providers/spotify';

/** The Spotify account row: log in with the client ID of the user's own Spotify app, or log out. */
export function SpotifyLogin() {
  const [, refresh] = useState(0);
  const [clientId, setClientId] = useState(savedClientId);
  const [error, setError] = useState('');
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
      </div>
    );
  }
  return (
    <form
      className="bard-account"
      onSubmit={(e) => {
        e.preventDefault();
        setError('');
        startLogin(clientId).catch((err: Error) => setError(err.message));
      }}
    >
      <input
        className="text-input"
        aria-label="Spotify client ID"
        placeholder="Spotify client ID"
        value={clientId}
        onChange={(e) => setClientId(e.target.value)}
      />
      <button type="submit" className="mana-button" disabled={!clientId.trim()}>
        Log in with Spotify
      </button>
      <p className="bard-note">
        Create an app at developer.spotify.com and add <code>{redirectUri()}</code> as its redirect URI.
      </p>
      {error && <p className="bard-error">{error}</p>}
    </form>
  );
}
