import { useEffect, useState } from 'react';
import type { Player } from '../player/playerStore';
import type { ItemKind, LibraryApi, LibraryItem } from '../providers/spotifyLibrary';

export type ListKind = Exclude<ItemKind, 'liked'>;
/** Loaded lists by kind, kept by the tab so that coming back from a playlist does not load again. */
export type LibraryCache = Map<ListKind, LibraryItem[]>;

/** What the library grid shows: everything in one grid, or one kind. */
export type LibraryFilter = 'all' | ListKind;
export const ALL_KINDS: ListKind[] = ['playlist', 'album', 'artist'];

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

/** What playing a playlist/album panel does: loads its first page and plays it. */
export function usePlayItem(p: Player, api: LibraryApi, onError: (message: string) => void) {
  return async (item: LibraryItem) => {
    try {
      const first = await api.tracks(item, 0);
      if (first.items.length) await p.playQueue(first.items, 0);
    } catch (e) {
      onError((e as Error).message);
    }
  };
}
