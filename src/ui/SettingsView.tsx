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
        <label className="bard-setting">
          <input type="checkbox" checked={s.barEnabled} onChange={(e) => p.setBarEnabled(e.target.checked)} />
          <span>
            Show the playback bar
            <span className="bard-note"> while music is loaded (across the bottom of the window)</span>
          </span>
        </label>
      </div>
    </section>
  );
}
