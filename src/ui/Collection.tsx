import { useEffect, useState } from 'react';
import { player, usePlayer, type Player } from '../player/playerStore';
import type { Track } from '../player/types';
import type { LibraryApi, LibraryItem, Page } from '../providers/spotifyLibrary';
import { Panel } from './Library';
import { showContextMenu } from './contextMenu';
import { endSongDrag, startSongDrag } from '../player/dragSong';
import { AppIcon } from './icons';
import { CoverPortrait } from './Portrait';
import { SpotifyLink } from './SpotifyLink';
import { useCoverColor } from './artworkColor';
import type { Nav } from './nav';
import { TrackRow } from './TrackRow';

interface Loaded {
  id: string;
  tracks: Track[];
  total: number;
  next: number | null;
}

/** One playlist, album or the liked songs: a header with the cover and the play button, then all songs. */
export function Collection({ item, p = player, n, api }: { item: LibraryItem; p?: Player; n: Nav; api: LibraryApi }) {
  const s = usePlayer(p);
  const isArtist = item.kind === 'artist';
  const key = `${item.kind}:${item.id}`;
  const [loaded, setLoaded] = useState<Loaded & { key: string }>();
  const [albums, setAlbums] = useState<{ key: string; items: LibraryItem[] }>();
  const [failed, setFailed] = useState<{ key: string; message: string }>();
  const [more, setMore] = useState(false);

  useEffect(() => {
    let stale = false;
    const fail = (e: Error) => !stale && setFailed({ key, message: e.message });
    if (isArtist) api.artistAlbums(item).then((items) => !stale && setAlbums({ key, items }), fail);
    else
      api
        .tracks(item, 0)
        .then(
          (r: Page<Track>) => !stale && setLoaded({ key, id: item.id, tracks: r.items, total: r.total, next: r.next }),
          fail,
        );
    return () => {
      stale = true;
    };
  }, [api, item, key, isArtist]);

  const here = loaded?.key === key ? loaded : undefined;
  const tracks = here?.tracks ?? [];
  const error = failed?.key === key ? failed.message : '';
  const current = s.queue[s.index];
  const showAlbum = item.kind !== 'album';
  const coverColor = useCoverColor(item.image);
  // The button pauses while this list's own song plays, resumes it when paused, and starts the list otherwise.
  const inThis = !!current && current.provider === 'spotify' && tracks.some((t) => t.id === current.id);
  const showsPause = inThis && s.playing;

  const loadMore = () => {
    if (!here || here.next === null) return;
    setMore(true);
    api
      .tracks(item, here.next)
      .then((r) =>
        setLoaded((old) =>
          old?.key === key ? { ...old, tracks: [...old.tracks, ...r.items], total: r.total, next: r.next } : old,
        ),
      )
      .catch((e: Error) => setFailed({ key, message: e.message }))
      .finally(() => setMore(false));
  };

  return (
    <section>
      <header className="bard-collection">
        <CoverPortrait item={item} />
        <div className="bard-collection__text">
          <span className="bard-eyebrow">
            {{ liked: 'Playlist', playlist: 'Playlist', album: 'Album', artist: 'Artist' }[item.kind]}
          </span>
          <div className="bard-collection__title">
            <h2>{item.title}</h2>
            <SpotifyLink height={24} label cover={coverColor} />
          </div>
          <p className="bard-note">
            {[
              item.subtitle !== 'Playlist' && item.subtitle !== 'Artist' ? item.subtitle : '',
              // A playlist's own subtitle already says how many songs it has.
              here && !/\bsongs?\b/.test(item.subtitle ?? '') && `${here.total} songs`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {!isArtist && (
            <div className="bard-actions">
              <button
                type="button"
                className="mana-button bard-bar__play"
                disabled={tracks.length === 0}
                title={showsPause ? 'Pause' : s.playAfterCurrent ? 'Play after the current song' : 'Play'}
                aria-label={showsPause ? 'Pause' : 'Play'}
                onClick={() => (inThis ? p.toggle() : void p.playList(tracks))}
              >
                <AppIcon name={showsPause ? 'bard.pause' : s.playAfterCurrent ? 'bard.play-after' : 'bard.play'} />
              </button>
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
            </div>
          )}
        </div>
      </header>
      {error && <p className="bard-error">{error}</p>}
      {isArtist ? (
        <>
          <h3>Albums and singles</h3>
          {!albums && !error && <p className="bard-note">Loading…</p>}
          {albums?.key === key && (
            <ul className="bard-grid">
              {albums.items.map((a) => (
                <Panel key={a.id} item={a} onOpen={() => n.go({ page: 'collection', item: a })} />
              ))}
            </ul>
          )}
        </>
      ) : (
        <>
          {!here && !error && <p className="bard-note">Loading…</p>}
          {here && tracks.length === 0 && !error && <p className="bard-note">No playable songs here.</p>}
          <ol className="bard-rows">
            {tracks.map((t, i) => (
              <TrackRow
                key={`${t.id}:${i}`}
                track={t}
                number={item.kind === 'album' ? i + 1 : undefined}
                showAlbum={showAlbum}
                current={current?.provider === 'spotify' && current.id === t.id}
                onPlay={() => void p.playQueue(tracks, i)}
                onSwipeRight={() => p.enqueue([t])}
                onSwipeLeft={() => p.enqueue([t], true)}
                rowProps={{
                  draggable: true,
                  onDragStart: (e) => {
                    e.dataTransfer.effectAllowed = 'copy';
                    e.dataTransfer.setData('text/plain', t.title);
                    startSongDrag(t);
                  },
                  onDragEnd: endSongDrag,
                  onContextMenu: (e) =>
                    showContextMenu(e, t.title, () => [
                      { label: 'Play now', icon: 'bard.play', onSelect: () => void p.playQueue(tracks, i) },
                      { label: 'Play next', icon: 'bard.queue-next', onSelect: () => p.enqueue([t], true) },
                      { label: 'Add to queue', icon: 'bard.queue-add', onSelect: () => p.enqueue([t]) },
                    ]),
                }}
              />
            ))}
          </ol>
          {more && <p className="bard-note">Loading…</p>}
          {here && here.next !== null && !more && (
            <button type="button" className="secondary-button" onClick={loadMore}>
              Load more
            </button>
          )}
        </>
      )}
    </section>
  );
}
