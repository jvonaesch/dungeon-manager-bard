import { player, usePlayer, type Player } from '../player/playerStore';
import { DevicePicker } from './DevicePicker';
import { SpotifyLogin } from './SpotifyLogin';

/** The settings page: the Spotify account and the playback bar switch. */
export function SettingsView({ p = player, onAccountChange }: { p?: Player; onAccountChange?: () => void }) {
  const s = usePlayer(p);
  return (
    <section>
      <h2>Settings</h2>
      <div className="bard-card">
        <h3>Spotify</h3>
        <SpotifyLogin onChange={onAccountChange} />
      </div>
      <DevicePicker />
      <div className="bard-card">
        <h3>Playback bar</h3>
        <label className="bard-setting bard-setting--switch">
          <input
            type="checkbox"
            role="switch"
            className="switch"
            checked={s.barEnabled}
            onChange={(e) => p.setBarEnabled(e.target.checked)}
          />
          <span>
            Show the playback bar
            <span className="bard-note"> while music is loaded (across the bottom of the window)</span>
          </span>
        </label>
      </div>
      <div className="bard-card">
        <h3>Playlists</h3>
        <label className="bard-setting bard-setting--switch">
          <input
            type="checkbox"
            role="switch"
            className="switch"
            checked={s.playAfterCurrent}
            onChange={(e) => p.setPlayAfterCurrent(e.target.checked)}
          />
          <span>
            Play after the current song
            <span className="bard-note">
              {' '}
              The play button of a playlist or album keeps the song that plays and only replaces the rest of the list
              (Next up); its icon is the same as the menu's "Play after current song". The right-click menu has both
              ways either way.
            </span>
          </span>
        </label>
        <label className="bard-setting bard-setting--switch">
          <input
            type="checkbox"
            role="switch"
            className="switch"
            checked={s.autoplay}
            onChange={(e) => p.setAutoplay(e.target.checked)}
          />
          <span>
            Keep playing recommendations
            <span className="bard-note">
              {' '}
              When the list is over, Spotify goes on with songs of its own choice (needs Autoplay on in Spotify; only
              when Bard controls a Spotify device).
            </span>
          </span>
        </label>
      </div>
    </section>
  );
}
