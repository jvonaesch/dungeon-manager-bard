import { useState, type MouseEvent, type ReactNode } from 'react';
import { player, usePlayer, type Player } from '../player/playerStore';
import { folders as appFolders, inFolder, unfiled, useFolders, type Folder, type Folders } from '../providers/folders';
import { pinKey, pinnedFirst, pins as appPins, usePins, type Pins } from '../providers/pins';
import { lastLoginError, missingScopes, spotifyAuth, startLogin } from '../providers/spotify';
import { LIKED_SONGS, type LibraryApi, type LibraryItem } from '../providers/spotifyLibrary';
import { showContextMenu } from './contextMenu';
import { AppIcon, HeartIcon, MusicIcon, PinIcon } from './icons';
import type { Nav } from './nav';
import type { LibraryCache } from './libraryHooks';
import {
  ALL_KINDS,
  SHOW_SMALL_TILES,
  useLists,
  usePlayItem,
  useQueueItem,
  type LibraryFilter,
  type ViewMode,
} from './libraryHooks';
import { Segmented } from './Segmented';
import { useMarquee } from './useMarquee';
import { SpotifyLogin } from './SpotifyLogin';
import { useSpotifyAuth } from './useAuth';

/** "New folder" is hidden for now (folders already made still show); the code behind it stays. */
const SHOW_NEW_FOLDER = false;

const FILTERS: { kind: LibraryFilter; label: string }[] = [
  { kind: 'all', label: 'All' },
  { kind: 'playlist', label: 'Playlists' },
  { kind: 'album', label: 'Albums' },
];

/** The cover of a panel: the image, or a placeholder (a heart for the liked songs). */
export function Cover({ item, round = false }: { item: LibraryItem; round?: boolean }) {
  return (
    <span className={`bard-cover${round || item.kind === 'artist' ? ' bard-cover--round' : ''}`}>
      {item.image ? (
        <img src={item.image} alt="" loading="lazy" />
      ) : (
        <span className={`bard-cover__empty${item.kind === 'liked' ? ' bard-cover__empty--liked' : ''}`}>
          {item.kind === 'liked' ? <HeartIcon /> : <MusicIcon />}
        </span>
      )}
    </span>
  );
}

/** A big panel: the cover, and below it the play button with the name. Nothing is drawn over the cover. */
export function Panel({
  item,
  onOpen,
  onPlay,
  playIcon = 'bard.play',
  menu,
  pinned,
  onContextMenu,
}: {
  item: LibraryItem;
  onOpen: () => void;
  onPlay?: () => void;
  /** The play button's icon: another one while a playlist plays after the current song (the setting). */
  playIcon?: 'bard.play' | 'bard.play-after';
  /** A control shown on the panel's corner while it is hovered (move to a folder). */
  menu?: ReactNode;
  /** Shows a pin on the cover (pinning itself is in the right-click menu). */
  pinned?: boolean;
  onContextMenu?: (e: MouseEvent) => void;
}) {
  const [scrollName, hoverHandlers] = useMarquee<HTMLElement>();
  return (
    <li className="bard-panel" onContextMenu={onContextMenu} {...hoverHandlers}>
      <div className="bard-panel__open">
        <button type="button" className="bard-panel__cover" aria-label={`Open ${item.title}`} onClick={onOpen}>
          <Cover item={item} />
        </button>
        <div className="bard-panel__line">
          {onPlay && (
            <button
              type="button"
              className="mana-button bard-panel__play"
              aria-label={`Play ${item.title}`}
              title={playIcon === 'bard.play-after' ? 'Play after the current song' : undefined}
              onClick={onPlay}
            >
              <AppIcon name={playIcon} />
            </button>
          )}
          {/* The name opens the panel by mouse; the cover button is the one in the tab order. */}
          <button type="button" className="bard-panel__text" tabIndex={-1} onClick={onOpen}>
            <span className="bard-panel__name">
              <strong ref={scrollName}>{item.title}</strong>
              {pinned && (
                <span className="bard-panel__pin" title="Pinned" role="img" aria-label="Pinned">
                  <PinIcon filled />
                </span>
              )}
            </span>
            {item.subtitle && <span>{item.subtitle}</span>}
          </button>
        </div>
      </div>
      {menu && <span className="bard-panel__menu">{menu}</span>}
    </li>
  );
}

/** A folder's cover: up to four of its playlists' covers as a mosaic. */
export function FolderCover({ items }: { items: LibraryItem[] }) {
  const images = items.flatMap((i) => (i.image ? [i.image] : [])).slice(0, 4);
  return (
    <span className="bard-cover bard-cover--mosaic">
      {images.length ? (
        images.map((src) => <img key={src} src={src} alt="" loading="lazy" />)
      ) : (
        <span className="bard-cover__empty">
          <MusicIcon />
        </span>
      )}
    </span>
  );
}

type FolderData = { folders: Folder[]; filed: Record<string, string> };

/** The control that moves a playlist into a folder (or back out); there is nothing to choose without folders. */
export function MoveToFolder({ item, data, f }: { item: LibraryItem; data: FolderData; f: Folders }) {
  if (!data.folders.length && !data.filed[item.id]) return null;
  return (
    <select
      className="bard-select bard-move"
      aria-label={`Folder of ${item.title}`}
      title="Move to folder"
      value={data.filed[item.id] ?? ''}
      onChange={(e) => f.file(item.id, e.target.value || null)}
    >
      <option value="">No folder</option>
      {data.folders.map((x) => (
        <option key={x.id} value={x.id}>
          {x.name}
        </option>
      ))}
    </select>
  );
}

/** A folder as a panel. */
function FolderPanel({ folder, items, onOpen }: { folder: Folder; items: LibraryItem[]; onOpen: () => void }) {
  return (
    <li className="bard-panel">
      <button type="button" className="bard-panel__open" aria-label={`Open folder ${folder.name}`} onClick={onOpen}>
        <FolderCover items={items} />
        <strong>{folder.name}</strong>
        <span>
          Folder · {items.length} playlist{items.length === 1 ? '' : 's'}
        </span>
      </button>
    </li>
  );
}

/** "New folder": a button that turns into a name field. */
function NewFolder({ f }: { f: Folders }) {
  const [open, setOpen] = useState(false);
  const [name, setName] = useState('');
  if (!open)
    return (
      <button type="button" className="secondary-button bard-dashed" onClick={() => setOpen(true)}>
        + New folder
      </button>
    );
  return (
    <form
      className="bard-newfolder"
      onSubmit={(e) => {
        e.preventDefault();
        f.create(name);
        setName('');
        setOpen(false);
      }}
    >
      <input
        className="text-input"
        aria-label="Folder name"
        placeholder="Folder name"
        autoFocus
        value={name}
        onChange={(e) => setName(e.target.value)}
      />
      <button type="submit" className="secondary-button" disabled={!name.trim()}>
        Create
      </button>
      <button type="button" className="secondary-button" onClick={() => setOpen(false)}>
        Cancel
      </button>
    </form>
  );
}

/** The playlists of a folder, as an own little library; the tab's back button leaves it. */
export function FolderView({
  id,
  p = player,
  n,
  api,
  cache,
  f = appFolders,
}: {
  id: string;
  p?: Player;
  n: Nav;
  api: LibraryApi;
  cache: LibraryCache;
  f?: Folders;
}) {
  const data = useFolders(f);
  useSpotifyAuth();
  const [playError, setPlayError] = useState('');
  const { lists, error } = useLists(['playlist'], api, cache, spotifyAuth() === 'signed-in');
  const items = lists.playlist;
  const playItem = usePlayItem(p, api, setPlayError);
  const playIcon = usePlayer(p).playAfterCurrent ? 'bard.play-after' : 'bard.play';
  const queueItem = useQueueItem(p, api, setPlayError);
  const folder = data.folders.find((x) => x.id === id);
  if (!folder) {
    return (
      <section>
        <p className="bard-note">This folder no longer exists.</p>
        <button type="button" className="secondary-button" onClick={() => n.go({ page: 'library' })}>
          Back to the library
        </button>
      </section>
    );
  }
  const mine = inFolder(items ?? [], data, id);
  return (
    <section>
      <header className="bard-collection">
        <FolderCover items={mine} />
        <div className="bard-collection__text">
          <span className="bard-eyebrow">Folder</span>
          <h2>{folder.name}</h2>
          <p className="bard-note">
            {mine.length} playlist{mine.length === 1 ? '' : 's'} · kept in Bard on this device
          </p>
          <div className="bard-actions">
            <button
              type="button"
              className="danger-button"
              onClick={() => {
                f.remove(id);
                n.back();
              }}
            >
              Delete folder
            </button>
          </div>
        </div>
      </header>
      {(error || playError) && <p className="bard-error">{error || playError}</p>}
      {!items && !error && <p className="bard-note">Loading…</p>}
      {items && mine.length === 0 && (
        <p className="bard-note">Empty. Move playlists here with the folder menu on a playlist in the library.</p>
      )}
      <ul className="bard-grid">
        {mine.map((item) => (
          <Panel
            key={item.id}
            item={item}
            onOpen={() => n.go({ page: 'collection', item })}
            onPlay={() => void playItem(item)}
            playIcon={playIcon}
            onContextMenu={(e) =>
              showContextMenu(e, item.title, () => [
                { label: 'Open', icon: 'arrow-right', onSelect: () => n.go({ page: 'collection', item }) },
                'separator',
                { label: 'Play now', icon: 'bard.play', onSelect: () => void playItem(item, true) },
                {
                  label: 'Play after current song',
                  icon: 'bard.play-after',
                  onSelect: () => void queueItem(item, 'continue'),
                },
                { label: 'Play next', icon: 'bard.queue-next', onSelect: () => void queueItem(item, 'top') },
                { label: 'Add to queue', icon: 'bard.queue-add', onSelect: () => void queueItem(item) },
              ])
            }
            menu={<MoveToFolder item={item} data={data} f={f} />}
          />
        ))}
      </ul>
    </section>
  );
}

/** The home of the tab: the saved playlists and albums (and the liked songs) as panels. */
export function Library({
  p = player,
  n,
  api,
  cache,
  kind,
  setKind,
  query,
  setQuery,
  view,
  setView,
  f = appFolders,
  pinStore = appPins,
}: {
  p?: Player;
  n: Nav;
  api: LibraryApi;
  cache: LibraryCache;
  kind: LibraryFilter;
  setKind: (k: LibraryFilter) => void;
  query: string;
  setQuery: (q: string) => void;
  view: ViewMode;
  setView: (v: ViewMode) => void;
  f?: Folders;
  pinStore?: Pins;
}) {
  useSpotifyAuth();
  const data = useFolders(f);
  const pinned = usePins(pinStore);
  const [playError, setPlayError] = useState('');
  const signedIn = spotifyAuth() === 'signed-in';
  const ready = signedIn && missingScopes().length === 0;
  const kinds = kind === 'all' ? ALL_KINDS : [kind];
  const { lists, error: listError, loading } = useLists(kinds, api, cache, ready);
  const playItem = usePlayItem(p, api, setPlayError);
  const playIcon = usePlayer(p).playAfterCurrent ? 'bard.play-after' : 'bard.play';
  const queueItem = useQueueItem(p, api, setPlayError);

  if (!signedIn) {
    return (
      <section className="bard-hero">
        <h2>Your music</h2>
        <p>Log in with Spotify to see your playlists and albums here and play them in the app.</p>
        <SpotifyLogin />
      </section>
    );
  }
  if (!ready) {
    return (
      <section className="bard-hero">
        <h2>One more step</h2>
        <p>Bard needs more permissions to read your library and play music. Log in again to grant them.</p>
        <button type="button" className="mana-button" onClick={() => void startLogin().catch(() => {})}>
          Log in with Spotify
        </button>
        {lastLoginError() && <p className="bard-error">{lastLoginError()}</p>}
      </section>
    );
  }

  const error = listError || playError;
  const open = (item: LibraryItem) => n.go({ page: 'collection', item });
  const showPlaylists = kind === 'all' || kind === 'playlist';
  const playlists = lists.playlist ?? [];
  const rest = kinds.filter((k) => k !== 'playlist').flatMap((k) => lists[k] ?? []);
  const q = query.trim().toLowerCase();
  const matches = (i: { title: string; subtitle?: string }) =>
    !q || i.title.toLowerCase().includes(q) || (i.subtitle ?? '').toLowerCase().includes(q);
  const shown = pinnedFirst(
    [...(showPlaylists ? [LIKED_SONGS] : []), ...(showPlaylists ? unfiled(playlists, data) : []), ...rest].filter(
      matches,
    ),
    pinned,
  );
  const shownFolders = data.folders.filter((x) => !q || x.name.toLowerCase().includes(q));
  const isPinned = (i: LibraryItem) => pinned.includes(pinKey(i));
  const hasPinned = shown.some(isPinned);
  const hasOthers = shown.some((i) => !isPinned(i)) || (showPlaylists && shownFolders.length > 0);
  const panel = (item: LibraryItem) => (
    <Panel
      key={`${item.kind}:${item.id}`}
      item={item}
      onOpen={() => open(item)}
      onPlay={item.kind === 'artist' ? undefined : () => void playItem(item)}
      playIcon={playIcon}
      pinned={isPinned(item)}
      onContextMenu={(e) =>
        showContextMenu(e, item.title, () => [
          { label: 'Open', icon: 'arrow-right', onSelect: () => open(item) },
          ...(item.kind === 'artist'
            ? []
            : [
                'separator' as const,
                { label: 'Play now', icon: 'bard.play', onSelect: () => void playItem(item, true) },
                {
                  label: 'Play after current song',
                  icon: 'bard.play-after',
                  onSelect: () => void queueItem(item, 'continue'),
                },
                { label: 'Play next', icon: 'bard.queue-next', onSelect: () => void queueItem(item, 'top') },
                { label: 'Add to queue', icon: 'bard.queue-add', onSelect: () => void queueItem(item) },
              ]),
          'separator' as const,
          isPinned(item)
            ? { label: 'Unpin', icon: 'bard.unpin', danger: true, onSelect: () => pinStore.toggle(pinKey(item)) }
            : { label: 'Pin to top', icon: 'bard.pin', onSelect: () => pinStore.toggle(pinKey(item)) },
        ])
      }
      menu={item.kind === 'playlist' ? <MoveToFolder item={item} data={data} f={f} /> : undefined}
    />
  );

  return (
    <section>
      <input
        type="search"
        className="text-input bard-search"
        aria-label="Search your library"
        placeholder="Search your library"
        value={query}
        onChange={(e) => setQuery(e.target.value)}
      />
      <div className="bard-chips">
        <Segmented
          label="Show"
          value={kind}
          choices={FILTERS.map((k) => ({ value: k.kind, label: k.label }))}
          onChange={setKind}
        />
        <div className="bard-chips__end">
          <Segmented
            label="View"
            value={view}
            choices={[
              { value: 'tiles', label: 'Big tiles', icon: <AppIcon name="bard.tiles-big" /> },
              ...(SHOW_SMALL_TILES
                ? [{ value: 'small' as const, label: 'Small tiles', icon: <AppIcon name="bard.tiles-small" /> }]
                : []),
              { value: 'list', label: 'List', icon: <AppIcon name="bard.rows" /> },
            ]}
            onChange={setView}
          />
        </div>
        {SHOW_NEW_FOLDER && showPlaylists && <NewFolder f={f} />}
      </div>
      {error && <p className="bard-error">{error}</p>}
      {loading && <p className="bard-note">Loading…</p>}
      {!loading && !error && shown.length === 0 && shownFolders.length === 0 && (
        <p className="bard-note">
          {q ? `Nothing in your library matches “${query.trim()}”.` : 'Nothing saved here yet.'}
        </p>
      )}
      <ul className={`bard-grid${view === 'tiles' ? '' : ` bard-grid--${view}`}`}>
        {shown.filter(isPinned).map(panel)}
        {hasPinned && hasOthers && <li className="bard-grid__separator" role="separator" />}
        {showPlaylists &&
          shownFolders.map((folder) => (
            <FolderPanel
              key={folder.id}
              folder={folder}
              items={inFolder(playlists, data, folder.id)}
              onOpen={() => n.go({ page: 'folder', id: folder.id })}
            />
          ))}
        {shown.filter((i) => !isPinned(i)).map(panel)}
      </ul>
      <p className="bard-note">
        Music service by{' '}
        <a href="https://www.spotify.com" target="_blank" rel="noreferrer">
          Spotify
        </a>
        . Spotify's local files are not shown.
      </p>
    </section>
  );
}
