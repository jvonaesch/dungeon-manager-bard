import { player, usePlayer, type Player } from '../player/playerStore';
import { formatTime } from './format';
import { CloseIcon, NextIcon, PauseIcon, PlayIcon, PrevIcon, RepeatIcon } from './icons';

/** The bar across the bottom of the whole window (a shell slot), shown once the user activates it. */
export function PlaybackBar({ p = player }: { p?: Player }) {
  const s = usePlayer(p);
  if (!s.barOpen) return null;
  const track = s.queue[s.index];
  return (
    <div className="bard-bar" role="region" aria-label="Playback bar">
      <div className="bard-bar__title">
        <strong>{track?.title ?? 'Nothing playing'}</strong>
        {track?.artist && <span> · {track.artist}</span>}
        {s.error && <span className="bard-error"> · {s.error}</span>}
      </div>
      <div className="bard-bar__controls">
        <button type="button" className="icon-button" title="Previous" onClick={() => p.previous()}>
          <PrevIcon />
        </button>
        <button
          type="button"
          className="icon-button"
          title={s.playing ? 'Pause' : 'Play'}
          aria-label={s.playing ? 'Pause' : 'Play'}
          onClick={() => p.toggle()}
        >
          {s.playing ? <PauseIcon /> : <PlayIcon />}
        </button>
        <button type="button" className="icon-button" title="Next" onClick={() => p.next()}>
          <NextIcon />
        </button>
        <button
          type="button"
          className="icon-button"
          title={`Repeat: ${s.repeat}`}
          aria-pressed={s.repeat !== 'off'}
          onClick={() => p.cycleRepeat()}
        >
          <RepeatIcon />
          {s.repeat === 'one' && <sup>1</sup>}
        </button>
      </div>
      <div className="bard-bar__seek">
        <span>{formatTime(s.position)}</span>
        <input
          type="range"
          aria-label="Position"
          min={0}
          max={s.duration || 0}
          step={1}
          value={Math.min(s.position, s.duration || 0)}
          onChange={(e) => p.seek(Number(e.target.value))}
        />
        <span>{formatTime(s.duration)}</span>
      </div>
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
      <button type="button" className="icon-button" title="Hide playback bar" onClick={() => p.setBarOpen(false)}>
        <CloseIcon />
      </button>
    </div>
  );
}
