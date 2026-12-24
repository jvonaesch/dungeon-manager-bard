import { useCallback, useEffect, useState } from 'react';
import { chooseDevice, chosenDevice, listDevices, type SpotifyDevice } from '../player/spotifyRemote';
import { sdkPlayerActive, sdkPlayerAvailable, setPlayInBrowser } from '../player/spotifyMode';
import { spotifyAuth } from '../providers/spotify';
import { useSpotifyAuth } from './useAuth';

const BROWSER = '__browser__';

/**
 * Which Spotify device plays (settings). Bard controls the Spotify app or speaker the user picks; with no choice the
 * device that is active in Spotify is used. A desktop browser can also play the sound itself ("This browser"); that
 * choice (and going back from it) reloads the page, since the player and the login rights differ.
 */
export function DevicePicker({ list = listDevices }: { list?: typeof listDevices }) {
  useSpotifyAuth();
  const [devices, setDevices] = useState<SpotifyDevice[]>([]);
  const [chosen, setChosen] = useState(() => chosenDevice());
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const signedIn = spotifyAuth() === 'signed-in';

  const refresh = useCallback(async () => {
    setBusy(true);
    setError('');
    try {
      setDevices(await list());
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }, [list]);

  const here = sdkPlayerActive();
  useEffect(() => {
    // The devices can only be listed when controlling Spotify (the browser player's login has no right to).
    if (!signedIn || here) return;
    let live = true;
    list().then(
      (d) => live && setDevices(d),
      (e: unknown) => live && setError((e as Error).message),
    );
    return () => {
      live = false;
    };
  }, [signedIn, here, list]);

  if (!signedIn) return null;
  const switchTo = (browser: boolean) => {
    setPlayInBrowser(browser);
    window.location.reload();
  };
  if (here) {
    return (
      <div className="bard-card">
        <h3>Playback device</h3>
        <p className="bard-note">
          The sound is made in this browser tab. To control the Spotify app on one of your devices instead, switch (you
          log in to Spotify once more for that).
        </p>
        <select
          className="bard-select"
          aria-label="Playback device"
          value="browser"
          onChange={(e) => e.target.value === 'spotify' && switchTo(false)}
        >
          <option value="browser">This browser (Bard plays the sound)</option>
          <option value="spotify">My Spotify app or device</option>
        </select>
      </div>
    );
  }
  const missing = chosen && !devices.some((d) => d.id === chosen);
  return (
    <div className="bard-card">
      <h3>Playback device</h3>
      <p className="bard-note">
        Bard controls the Spotify app on one of your devices (Spotify Premium needed). Open Spotify there once so it
        shows up in this list.
      </p>
      <div className="bard-device">
        <select
          className="bard-select"
          aria-label="Playback device"
          value={chosen}
          onChange={(e) => {
            if (e.target.value === BROWSER) return switchTo(true);
            setChosen(e.target.value);
            chooseDevice(e.target.value);
          }}
        >
          <option value="">The active Spotify device</option>
          {missing && <option value={chosen}>Saved device (not found right now)</option>}
          {devices.map((d) => (
            <option key={d.id} value={d.id}>
              {d.name} ({d.type}){d.active ? ' · active' : ''}
            </option>
          ))}
          {sdkPlayerAvailable() && <option value={BROWSER}>This browser (Bard plays the sound)</option>}
        </select>
        <button type="button" className="secondary-button" disabled={busy} onClick={() => void refresh()}>
          {busy ? 'Looking…' : 'Refresh'}
        </button>
      </div>
      {!busy && !error && !devices.length && (
        <p className="bard-note">No Spotify device found. Open Spotify on your phone or computer and refresh.</p>
      )}
      {error && <p className="bard-error">{error}</p>}
    </div>
  );
}
