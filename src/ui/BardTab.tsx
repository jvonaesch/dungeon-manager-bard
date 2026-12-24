import { useEffect, useState, useSyncExternalStore } from 'react';
import { player, type Player } from '../player/playerStore';
import { libraryApi, type LibraryApi } from '../providers/spotifyLibrary';
import { spotifyAuth } from '../providers/spotify';
import { useSpotifyAuth } from './useAuth';
import { Collection } from './Collection';
import { AppIcon } from './icons';
import { SpotifyLink } from './SpotifyLink';
import { FolderView, Library } from './Library';
import { loadViewMode, saveViewMode, type LibraryCache, type LibraryFilter, type ViewMode } from './libraryHooks';
import { claimNav, createNav, nav, ownsSharedNav, subscribeClaims, useNav, type Nav } from './nav';
import { Segmented } from './Segmented';
import { PlayingView } from './PlayingView';
import { QueueView } from './QueueView';
import { SettingsView } from './SettingsView';
import { spaceToggle } from './useSpaceToggle';

const PAGES = [
  { page: 'library', label: 'Library' },
  { page: 'queue', label: 'Queue' },
  { page: 'settings', label: 'Settings' },
] as const;

/** The Music tab: the library of panels, a playlist/album/artist, the queue and the settings. */
export function BardTab({ p = player, n: given, api = libraryApi }: { p?: Player; n?: Nav; api?: LibraryApi }) {
  // The first open tab shows the shared navigation (the playback bar opens the queue there), further tabs have their own.
  const [token] = useState(() => Symbol('bard tab'));
  const [own] = useState(() => createNav());
  useEffect(() => (given ? undefined : claimNav(token)), [given, token]);
  const first = useSyncExternalStore(subscribeClaims, () => ownsSharedNav(token));
  const n = given ?? (first ? nav : own);
  const { route, canBack } = useNav(n);
  useSpotifyAuth();
  const [kind, setKind] = useState<LibraryFilter>('all');
  const [query, setQuery] = useState('');
  const [view, setViewState] = useState<ViewMode>(() => loadViewMode());
  const setView = (v: ViewMode) => {
    saveViewMode(v);
    setViewState(v);
  };
  const [cache] = useState<LibraryCache>(() => new Map());
  const top =
    route.page === 'collection' || route.page === 'folder' || route.page === 'playing' ? 'library' : route.page;

  return (
    <div className="bard-tab" onKeyDown={spaceToggle(p)}>
      <header className="bard-head">
        {canBack ? (
          <button
            type="button"
            className="icon-button bard-hex"
            aria-label="Back"
            title="Back"
            onClick={() => n.back()}
          >
            <AppIcon name="arrow-left" />
          </button>
        ) : (
          <h1 className="bard-title">
            <span className="bard-title__name">Bard</span>
            {spotifyAuth() === 'signed-in' && <SpotifyLink />}
          </h1>
        )}
        <div className="bard-nav">
          <Segmented
            label="Music"
            value={top}
            choices={PAGES.map((x) => ({ value: x.page, label: x.label }))}
            onChange={(page) => n.go({ page })}
          />
        </div>
      </header>
      {route.page === 'library' && (
        <Library
          p={p}
          n={n}
          api={api}
          cache={cache}
          kind={kind}
          setKind={setKind}
          query={query}
          setQuery={setQuery}
          view={view}
          setView={setView}
        />
      )}
      {route.page === 'folder' && <FolderView id={route.id} p={p} n={n} api={api} cache={cache} />}
      {route.page === 'collection' && <Collection item={route.item} p={p} n={n} api={api} />}
      {route.page === 'playing' && <PlayingView p={p} n={n} />}
      {route.page === 'queue' && <QueueView p={p} />}
      {route.page === 'settings' && <SettingsView p={p} onAccountChange={() => cache.clear()} />}
    </div>
  );
}
