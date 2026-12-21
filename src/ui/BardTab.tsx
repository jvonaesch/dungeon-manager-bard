import { useRef } from 'react';
import { player, usePlayer, type Player } from '../player/playerStore';
import { tracksFromFiles } from '../providers/local';
import { SpotifyLogin } from './SpotifyLogin';
import { formatTime } from './format';

/** The Bard tab: pick local files, see the queue and the providers, switch the playback bar on. */
export function BardTab({ p = player }: { p?: Player }) {
  const s = usePlayer(p);
  const input = useRef<HTMLInputElement>(null);
  return (
    <div className="bard-tab">
      <h2>Bard</h2>
      <section>
        <h3>Local files</h3>
        <input
          ref={input}
          type="file"
          accept="audio/*"
          multiple
          hidden
          aria-label="Choose audio files"
          onChange={(e) => {
            const tracks = tracksFromFiles(e.target.files ?? []);
            if (tracks.length) void p.playQueue([...s.queue, ...tracks], s.queue.length);
            e.target.value = '';
          }}
        />
        <button type="button" className="secondary-button" onClick={() => input.current?.click()}>
          Add audio files…
        </button>{' '}
        <label>
          <input type="checkbox" checked={s.barOpen} onChange={(e) => p.setBarOpen(e.target.checked)} /> Show playback
          bar
        </label>
      </section>
      <section>
        <h3>Queue</h3>
        {s.queue.length === 0 && <p>Nothing queued yet.</p>}
        <ol className="bard-queue">
          {s.queue.map((t, i) => (
            <li key={t.id} aria-current={i === s.index}>
              <button type="button" className="bard-link" onClick={() => void p.playQueue(s.queue, i)}>
                {t.title}
              </button>
              <span>{formatTime(t.duration ?? NaN)}</span>
              <button
                type="button"
                className="bard-link"
                aria-label={`Remove ${t.title}`}
                onClick={() => p.removeAt(i)}
              >
                ×
              </button>
            </li>
          ))}
        </ol>
      </section>
      <section>
        <h3>Spotify</h3>
        <SpotifyLogin />
      </section>
    </div>
  );
}
