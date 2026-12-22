import { useState } from 'react';
import { player, type Player } from '../player/playerStore';
import { libraryApi, type LibraryApi } from '../providers/spotifyLibrary';
import { spotifyAuth } from '../providers/spotify';
import { useSpotifyAuth } from './useAuth';
import { Collection } from './Collection';
import { AppIcon } from './icons';
import { SpotifyLink } from './SpotifyLink';
import { FolderView, Library } from './Library';
import { loadViewMode, saveViewMode, type LibraryCache, type LibraryFilter, type ViewMode } from './libraryHooks';
import { nav, useNav, type Nav } from './nav';
import { Segmented } from './Segmented';
import { QueueView } from './QueueView';
import { SettingsView } from './SettingsView';

const PAGES = [
  { page: 'library', label: 'Library' },
  { page: 'queue', label: 'Queue' },
  { page: 'settings', label: 'Settings' },
] as const;

/** The Music tab: the library of panels, a playlist/album/artist, the queue and the settings. */
export function BardTab({ p = player, n = nav, api = libraryApi }: { p?: Player; n?: Nav; api?: LibraryApi }) {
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
  const top = route.page === 'collection' || route.page === 'folder' ? 'library' : route.page;

  return (
    <div className="bard-tab">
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
      {route.page === 'queue' && <QueueView p={p} />}
      {route.page === 'settings' && <SettingsView p={p} onAccountChange={() => cache.clear()} />}
    </div>
  );
}
