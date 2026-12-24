import { useEffect, useState } from 'react';
import type { Player } from '../player/playerStore';
import type { Track } from '../player/types';
import type { LibraryApi, LibraryItem, Page } from '../providers/spotifyLibrary';

/** The kinds of saved lists the library shows (the user's own playlists and saved albums). */
export type ListKind = 'playlist' | 'album';
/** Loaded lists by kind, kept by the tab so that coming back from a playlist does not load again. */
export type LibraryCache = Map<ListKind, LibraryItem[]>;

/** What the library grid shows: everything in one grid, or one kind. */
export type LibraryFilter = 'all' | ListKind;
export const ALL_KINDS: ListKind[] = ['playlist', 'album'];

/** The saved lists of some kinds, each loaded once into the tab's cache (all in parallel). */
export function useLists(kinds: ListKind[], api: LibraryApi, cache: LibraryCache, enabled: boolean) {
  const [, bump] = useState(0);
  const [failed, setFailed] = useState<{ kind: ListKind; message: string }>();
  const wanted = kinds.join(',');
  useEffect(() => {
    if (!enabled) return;
    let stale = false;
    for (const kind of wanted.split(',') as ListKind[]) {
      if (cache.has(kind)) continue;
      api.list(kind).then(
        (items) => {
          cache.set(kind, items);
          if (!stale) bump((x) => x + 1);
        },
        (e: Error) => !stale && setFailed({ kind, message: e.message }),
      );
    }
    return () => {
      stale = true;
    };
  }, [enabled, wanted, api, cache]);
  const lists: Partial<Record<ListKind, LibraryItem[]>> = {};
  for (const k of kinds) lists[k] = cache.get(k);
  const missing = kinds.filter((k) => !cache.has(k));
  const error = failed && missing.includes(failed.kind) ? failed.message : '';
  return { lists, error, loading: missing.length > 0 && !error };
}

/** What playing a playlist/album panel does: loads its first page and plays it (after the current song with that setting). */
export function usePlayItem(p: Player, api: LibraryApi, onError: (message: string) => void) {
  /** `now`: always replaces what plays (the right-click menu), whatever the "play after current" setting says. */
  return async (item: LibraryItem, now = false) => {
    try {
      const first = await api.tracks(item, 0);
      if (first.items.length) await (now ? p.playQueue(first.items) : p.playList(first.items));
    } catch (e) {
      onError((e as Error).message);
    }
  };
}

/**
 * Adds all songs of a playlist/album panel to the end of the queue (`end`), to the top of it (`top`), or makes them the
 * rest of the list after the current song (`continue`: what plays now keeps playing). Up to 500 songs; it starts when
 * nothing is loaded.
 */
export function useQueueItem(p: Player, api: LibraryApi, onError: (message: string) => void) {
  return async (item: LibraryItem, how: 'end' | 'top' | 'continue' = 'end') => {
    try {
      const tracks: Track[] = [];
      for (let offset: number | null = 0, pages = 0; offset !== null && pages < 10; pages++) {
        const page: Page<Track> = await api.tracks(item, offset);
        tracks.push(...page.items);
        offset = page.next;
      }
      if (!tracks.length) return;
      if (how === 'continue') p.continueWith(tracks);
      else p.enqueue(tracks, how === 'top');
    } catch (e) {
      onError((e as Error).message);
    }
  };
}

/** How the library shows its items: big tiles, small tiles, or one row each. Remembered on this device. */
export type ViewMode = 'tiles' | 'small' | 'list';
/** The small tiles view is switched off for now (its code and styles stay); a saved choice of it falls back to big tiles. */
export const SHOW_SMALL_TILES = false;
const VIEW_KEY = 'bard.view';

export function loadViewMode(store: Pick<Storage, 'getItem'> = localStorage): ViewMode {
  try {
    const v = store.getItem(VIEW_KEY);
    return v === 'list' || (v === 'small' && SHOW_SMALL_TILES) ? v : 'tiles';
  } catch {
    return 'tiles';
  }
}

export function saveViewMode(mode: ViewMode, store: Pick<Storage, 'setItem'> = localStorage): void {
  try {
    store.setItem(VIEW_KEY, mode);
  } catch {
    // Not remembered then.
  }
}
