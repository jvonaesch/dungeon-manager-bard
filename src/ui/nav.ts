import { useSyncExternalStore } from 'react';
import type { LibraryItem } from '../providers/spotifyLibrary';

/** Where the Music tab is: the library, a playlist folder, one playlist/album/artist, the queue or the settings. */
export type Route =
  | { page: 'library' }
  | { page: 'folder'; id: string }
  | { page: 'collection'; item: LibraryItem }
  | { page: 'queue' }
  | { page: 'playing' }
  | { page: 'settings' };

export interface NavState {
  route: Route;
  canBack: boolean;
}

/**
 * Navigation inside the Music tab, a small store of its own so that the playback bar (outside the tab) can open the
 * queue. The three main pages replace the history; a folder or collection is pushed on top of it (back leaves it).
 */
export function createNav() {
  let stack: Route[] = [{ page: 'library' }];
  let state: NavState = { route: stack[0], canBack: false };
  const listeners = new Set<() => void>();
  const commit = () => {
    state = { route: stack[stack.length - 1], canBack: stack.length > 1 };
    listeners.forEach((l) => l());
  };
  return {
    getState: () => state,
    subscribe(l: () => void) {
      listeners.add(l);
      return () => listeners.delete(l);
    },
    go(route: Route) {
      stack =
        route.page === 'collection' || route.page === 'folder' || route.page === 'playing'
          ? [...stack, route]
          : [route];
      commit();
    },
    back() {
      if (stack.length < 2) return;
      stack = stack.slice(0, -1);
      commit();
    },
  };
}

export type Nav = ReturnType<typeof createNav>;

/** The navigation of the Music tab. */
export const nav = createNav();

export function useNav(n: Nav = nav): NavState {
  return useSyncExternalStore(n.subscribe, n.getState);
}

/**
 * Bard can be open in several tabs (Ctrl+Shift on its toolbar button). The first one uses the shared `nav`, which the
 * playback bar's queue button drives; every other tab gets a navigation of its own so the tabs do not follow each other.
 * Closing the first hands the shared one to the next.
 */
const claims: symbol[] = [];
const claimListeners = new Set<() => void>();
const claimsChanged = () => claimListeners.forEach((l) => l());

/** Registers an open tab; the returned function releases it. */
export function claimNav(token: symbol): () => void {
  claims.push(token);
  claimsChanged();
  return () => {
    claims.splice(claims.indexOf(token), 1);
    claimsChanged();
  };
}

export function subscribeClaims(l: () => void): () => void {
  claimListeners.add(l);
  return () => claimListeners.delete(l);
}

export function ownsSharedNav(token: symbol): boolean {
  return claims[0] === token;
}
