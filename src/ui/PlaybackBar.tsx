import { openExtensionView } from '@dungeon-manager/host';
import { barVisible, player, usePlayer, type Player } from '../player/playerStore';
import { BARD_VIEW } from '../view';
import { formatTime } from './format';
import { AppIcon } from './icons';
import { nav, useNav, type Nav } from './nav';

/**
 * The bar across the bottom of the whole window (a shell slot), shown while a track is loaded (switch it off in the
 * Music tab's settings): the track on the left, controls and position in the middle, queue and volume on the right.
 */
export function PlaybackBar({ p = player, n = nav }: { p?: Player; n?: Nav }) {
  const s = usePlayer(p);
  const { route } = useNav(n);
  if (!barVisible(s)) return null;
  const track = s.queue[s.index];
  return (
    <div className="bard-bar" role="region" aria-label="Playback bar">
      <div className="bard-bar__track">
        {track?.image ? <img src={track.image} alt="" width={48} height={48} /> : <span className="bard-bar__art" />}
        <div className="bard-bar__title">
          <strong>{track?.title ?? 'Nothing playing'}</strong>
          <span className={s.error ? 'bard-error' : undefined}>{s.error ?? track?.artist}</span>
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
          />
          <span className="bard-bar__time">{formatTime(s.duration)}</span>
        </div>
      </div>
      <div className="bard-bar__side">
        <button
          type="button"
          className="icon-button bard-hex"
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
