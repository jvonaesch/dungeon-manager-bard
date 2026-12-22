import { useSyncExternalStore } from 'react';
import type { LibraryItem } from './spotifyLibrary';

/**
 * Pinned library items (playlists, artists, albums, the liked songs): kept on this device only (`localStorage`), they
 * are not related to the Spotify account and change nothing there. Pinned items come first, in the order pinned.
 */
const KEY = 'bard.pins';

export const pinKey = (item: Pick<LibraryItem, 'kind' | 'id'>): string => `${item.kind}:${item.id}`;

function read(store: Pick<Storage, 'getItem'>): string[] {
  try {
    const keys: unknown = JSON.parse(store.getItem(KEY) ?? '[]');
    return Array.isArray(keys) ? keys.filter((k): k is string => typeof k === 'string') : [];
  } catch {
    return [];
  }
}

export function createPins(store: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'> = localStorage) {
  let keys = read(store);
  const listeners = new Set<() => void>();
  return {
    getState: () => keys,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    toggle(key: string) {
      keys = keys.includes(key) ? keys.filter((k) => k !== key) : [...keys, key];
      try {
        store.setItem(KEY, JSON.stringify(keys));
      } catch {
        // The pins then last for this session only.
      }
      listeners.forEach((l) => l());
    },
    /** Forgets all pins (they refer to items of the Spotify account; used when the account is disconnected). */
    clear() {
      keys = [];
      try {
        store.removeItem(KEY);
      } catch {
        // Nothing more to do.
      }
      listeners.forEach((l) => l());
    },
  };
}

export type Pins = ReturnType<typeof createPins>;

/** The app-wide pins. */
export const pins = createPins();

export const usePins = (p: Pins = pins): string[] => useSyncExternalStore(p.subscribe, p.getState);

/** Pinned items first (in the order they were pinned), the others after them in their order. */
export function pinnedFirst<T extends Pick<LibraryItem, 'kind' | 'id'>>(items: T[], keys: string[]): T[] {
  const rank = (i: T) => {
    const at = keys.indexOf(pinKey(i));
    return at < 0 ? Infinity : at;
  };
  return items
    .map((item, order) => ({ item, order, r: rank(item) }))
    .sort((a, b) => (a.r === b.r ? a.order - b.order : a.r < b.r ? -1 : 1))
    .map((x) => x.item);
}
