import { useRef, useState, type MouseEvent } from 'react';
import { showContextMenu } from './contextMenu';
import { player, usePlayer, type Player } from '../player/playerStore';
import { tracksFromFiles } from '../providers/local';
import { TrackRow } from './TrackRow';

/** The queue: what plays now and what comes next. Local audio files can be added here. */
export function QueueView({ p = player }: { p?: Player }) {
  const s = usePlayer(p);
  const input = useRef<HTMLInputElement>(null);
  // The row being dragged and the one it is over (queue positions).
  const [drag, setDrag] = useState<{ from: number; over: number } | null>(null);
  const now = s.queue[s.index];
  /** Right-click on a queued song: the app's own context menu (when the app has it), with Play and Remove. */
  const menuFor = (at: number) => (e: MouseEvent) =>
    showContextMenu(e, s.queue[at].title, () => [
      { label: 'Play now', onSelect: () => void p.playQueue(s.queue, at) },
      'separator',
      { label: 'Remove from queue', danger: true, onSelect: () => p.removeAt(at) },
    ]);
  const rest = s.index >= 0 ? s.queue.slice(s.index + 1) : s.queue;
  const offset = s.index >= 0 ? s.index + 1 : 0;

  return (
    <section>
      <div className="bard-section-head">
        <h2>Queue</h2>
        <div className="bard-actions">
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
          </button>
          <button type="button" className="secondary-button" disabled={s.queue.length === 0} onClick={() => p.clear()}>
            Clear
          </button>
        </div>
      </div>
      {s.queue.length === 0 && <p className="bard-note">Nothing queued. Play something from your library.</p>}
      {now && (
        <>
          <h3>Now playing</h3>
          <ol className="bard-rows">
            <TrackRow track={now} current onPlay={() => p.toggle()} />
          </ol>
        </>
      )}
      {rest.length > 0 && (
        <>
          <h3>{now ? 'Next up' : 'Queued'}</h3>
          <p className="bard-note">Drag songs to reorder them.</p>
          <ol className="bard-rows">
            {rest.map((t, i) => {
              const at = offset + i;
              const side = drag && drag.over === at && drag.from !== at ? (drag.from < at ? 'below' : 'above') : '';
              return (
                <TrackRow
                  key={`${t.id}:${at}`}
                  className={`bard-row--draggable${drag?.from === at ? ' bard-row--dragging' : ''}${side ? ` bard-row--drop-${side}` : ''}`}
                  rowProps={{
                    draggable: true,
                    onContextMenu: menuFor(at),
                    onDragStart: (e) => {
                      e.dataTransfer.effectAllowed = 'move';
                      e.dataTransfer.setData('text/plain', String(at));
                      setDrag({ from: at, over: at });
                    },
                    onDragOver: (e) => {
                      if (!drag) return;
                      e.preventDefault();
                      e.dataTransfer.dropEffect = 'move';
                      if (drag.over !== at) setDrag({ ...drag, over: at });
                    },
                    onDrop: (e) => {
                      e.preventDefault();
                      if (drag) p.move(drag.from, at);
                      setDrag(null);
                    },
                    onDragEnd: () => setDrag(null),
                  }}
                  track={t}
                  number={i + 1}
                  current={false}
                  onPlay={() => void p.playQueue(s.queue, at)}
                  trailing={
                    <button
                      type="button"
                      className="icon-button bard-row__remove"
                      aria-label={`Remove ${t.title}`}
                      title="Remove"
                      onClick={() => p.removeAt(at)}
                    >
                      ×
                    </button>
                  }
                />
              );
            })}
          </ol>
        </>
      )}
    </section>
  );
}
