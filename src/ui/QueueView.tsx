import { useRef, useState, type DragEvent, type MouseEvent } from 'react';
import { player, usePlayer, type Player } from '../player/playerStore';
import type { Track } from '../player/types';
import { tracksFromFiles } from '../providers/local';
import { showContextMenu } from './contextMenu';
import { draggedSong, endSongDrag } from '../player/dragSong';
import { AppIcon } from './icons';
import { TrackRow } from './TrackRow';

type ListName = 'queue' | 'next';

/**
 * The queue page: what plays now, "Your queue" (songs added with Add to queue, they play first) and "Next up" (the
 * rest of the playlist or album being played). Songs can be dragged inside a list to reorder them and from one list to
 * the other: a song dropped into Next up takes its place among the songs coming from the playlist, one dropped into
 * the queue plays before them. Local audio files can be added here.
 */
export function QueueView({ p = player }: { p?: Player }) {
  const s = usePlayer(p);
  const input = useRef<HTMLInputElement>(null);
  // The song being dragged (its position in the queue) and where it would land.
  const [drag, setDrag] = useState<{ from: number; over: { list: ListName; pos: number } | null } | null>(null);

  const now = s.queue[s.index];
  const o = s.index + 1;
  const after = s.queue.slice(o).map((track, k) => ({ track, at: o + k }));
  const lists: Record<ListName, { track: Track; at: number }[]> = {
    queue: after.filter((x) => x.track.queued),
    next: after.filter((x) => !x.track.queued),
  };

  /** Right-click on a song of the lists: the app's own menu (when the app has it), with Play now and Remove. */
  const menuFor = (at: number) => (e: MouseEvent) =>
    showContextMenu(e, s.queue[at].title, () => [
      { label: 'Play now', icon: 'bard.play', onSelect: () => void p.playQueue(s.queue, at) },
      'separator',
      { label: 'Remove from queue', icon: 'trash', danger: true, onSelect: () => p.removeAt(at) },
    ]);

  const over = (list: ListName, pos: number) => (e: DragEvent) => {
    // A song from a playlist (maybe from another Bard tab) can be dropped into either list.
    if (!drag && draggedSong()) {
      e.preventDefault();
      e.stopPropagation();
      e.dataTransfer.dropEffect = 'copy';
      return;
    }
    if (!drag) return;
    e.preventDefault();
    e.stopPropagation();
    e.dataTransfer.dropEffect = 'move';
    if (drag.over?.list !== list || drag.over.pos !== pos) setDrag({ ...drag, over: { list, pos } });
  };
  const drop = (list: ListName, pos: number) => (e: DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    const song = draggedSong();
    if (!drag && song) {
      p.insert(song, list, pos);
      endSongDrag();
      return;
    }
    if (drag) p.moveTo(drag.from, list, pos);
    setDrag(null);
  };

  const section = (list: ListName, title: string, hint: string) => {
    const rows = lists[list];
    const end = drag?.over?.list === list && drag.over.pos >= rows.length;
    return (
      <>
        <h3>{title}</h3>
        <ol
          className={`bard-rows${end ? ' bard-rows--drop-end' : ''}${rows.length ? '' : ' bard-rows--empty'}`}
          aria-label={title}
          onDragOver={over(list, rows.length)}
          onDrop={drop(list, rows.length)}
        >
          {rows.length === 0 && <li className="bard-rows__hint bard-note">{hint}</li>}
          {rows.map(({ track, at }, j) => {
            const target = drag?.over?.list === list && drag.over.pos === j && drag.from !== at;
            return (
              <TrackRow
                key={`${track.id}:${at}`}
                track={track}
                current={false}
                className={`bard-row--draggable${drag?.from === at ? ' bard-row--dragging' : ''}${target ? ' bard-row--drop-above' : ''}`}
                rowProps={{
                  draggable: true,
                  onContextMenu: menuFor(at),
                  onDragStart: (e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', String(at));
                    setDrag({ from: at, over: null });
                  },
                  onDragOver: over(list, j),
                  onDrop: drop(list, j),
                  onDragEnd: () => setDrag(null),
                }}
                onPlay={() => void p.playQueue(s.queue, at)}
                trailing={
                  <button
                    type="button"
                    className="icon-button bard-hex bard-row__remove"
                    aria-label={`Remove ${track.title}`}
                    title="Remove"
                    onClick={() => p.removeAt(at)}
                  >
                    <AppIcon name="close" size={14} />
                  </button>
                }
              />
            );
          })}
        </ol>
      </>
    );
  };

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
          <button
            type="button"
            className="icon-button bard-hex"
            title={s.shuffle ? 'Shuffle: on' : 'Shuffle: off'}
            aria-label="Shuffle"
            aria-pressed={s.shuffle}
            onClick={() => p.toggleShuffle()}
          >
            <AppIcon name={s.shuffle ? 'bard.shuffle' : 'bard.shuffle-off'} />
          </button>
          <button type="button" className="secondary-button" onClick={() => input.current?.click()}>
            Add audio files…
          </button>
          <button type="button" className="secondary-button" disabled={s.queue.length === 0} onClick={() => p.clear()}>
            Clear
          </button>
        </div>
      </div>
      {now && (
        <>
          <h3>Now playing</h3>
          <ol className="bard-rows">
            <TrackRow track={now} current onPlay={() => p.toggle()} />
          </ol>
        </>
      )}
      {s.queue.length > 0 && (
        <>
          {section('queue', 'Your queue', 'Drag songs here to play them first.')}
          {section('next', 'Next up', 'The rest of the playlist or album plays here.')}
        </>
      )}
    </section>
  );
}
