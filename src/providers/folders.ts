import { useSyncExternalStore } from 'react';
import type { LibraryItem } from './spotifyLibrary';

/**
 * Playlist folders. Spotify's Web API does not expose the folders of its own apps, so these are Bard's: kept on this
 * device (`localStorage`), they only group playlists inside Bard and change nothing at Spotify.
 */
export interface Folder {
  id: string;
  name: string;
}

interface Data {
  folders: Folder[];
  /** Playlist id -> folder id. */
  filed: Record<string, string>;
}

const KEY = 'bard.folders';

function read(store: Pick<Storage, 'getItem'>): Data {
  try {
    const d = JSON.parse(store.getItem(KEY) ?? '{}') as Partial<Data>;
    return { folders: d.folders ?? [], filed: d.filed ?? {} };
  } catch {
    return { folders: [], filed: {} };
  }
}

export function createFolders(store: Pick<Storage, 'getItem' | 'setItem'> = localStorage) {
  let data = read(store);
  const listeners = new Set<() => void>();
  const commit = (next: Data) => {
    data = next;
    try {
      store.setItem(KEY, JSON.stringify(data));
    } catch {
      // The folders then last for this session only.
    }
    listeners.forEach((l) => l());
  };
  return {
    getState: () => data,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    /** Makes a folder and returns it; a blank name gets none. */
    create(name: string): Folder | null {
      const n = name.trim();
      if (!n) return null;
      const folder = { id: `f${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}`, name: n };
      commit({ ...data, folders: [...data.folders, folder] });
      return folder;
    },
    /** Deletes a folder; its playlists are back in the library. */
    remove(id: string) {
      commit({
        folders: data.folders.filter((f) => f.id !== id),
        filed: Object.fromEntries(Object.entries(data.filed).filter(([, f]) => f !== id)),
      });
    },
    /** Forgets which playlists are in which folder (they are the account's playlists; used when it is disconnected). */
    forgetPlaylists() {
      commit({ ...data, filed: {} });
    },
    /** Puts a playlist in a folder, or (null) back in the library. */
    file(playlistId: string, folderId: string | null) {
      const filed = { ...data.filed };
      if (folderId) filed[playlistId] = folderId;
      else delete filed[playlistId];
      commit({ ...data, filed });
    },
  };
}

export type Folders = ReturnType<typeof createFolders>;

/** The app-wide folders. */
export const folders = createFolders();

export function useFolders(f: Folders = folders): Data {
  return useSyncExternalStore(f.subscribe, f.getState);
}

/** Splits playlists into the ones of a folder and the ones outside any (a deleted folder's are outside). */
export function inFolder(items: LibraryItem[], data: Data, folderId: string): LibraryItem[] {
  return items.filter((i) => data.filed[i.id] === folderId);
}
export function unfiled(items: LibraryItem[], data: Data): LibraryItem[] {
  const ids = new Set(data.folders.map((f) => f.id));
  return items.filter((i) => !ids.has(data.filed[i.id]));
}
