import { useEffect, useState } from 'react';
import { player, usePlayer, type Player } from '../player/playerStore';
import type { Track } from '../player/types';
import type { LibraryApi, LibraryItem, Page } from '../providers/spotifyLibrary';
import { Cover, Panel } from './Library';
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
        <Cover item={item} />
        <div className="bard-collection__text">
          <span className="bard-eyebrow">
            {{ liked: 'Playlist', playlist: 'Playlist', album: 'Album', artist: 'Artist' }[item.kind]}
          </span>
          <h2>{item.title}</h2>
          <p className="bard-note">
            {[
              item.subtitle !== 'Playlist' && item.subtitle !== 'Artist' ? item.subtitle : '',
              here && `${here.total} songs`,
            ]
              .filter(Boolean)
              .join(' · ')}
          </p>
          {!isArtist && (
            <div className="bard-actions">
              <button
                type="button"
                className="mana-button"
                disabled={tracks.length === 0}
                onClick={() => void p.playQueue(tracks, 0)}
              >
                Play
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
                number={i + 1}
                showAlbum={showAlbum}
                current={current?.provider === 'spotify' && current.id === t.id}
                onPlay={() => void p.playQueue(tracks, i)}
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
