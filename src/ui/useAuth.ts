import { useSyncExternalStore } from 'react';
import { authSnapshot, subscribeAuth } from '../providers/spotify';

/** Re-renders the component when the Spotify login state changes; returns a version number. */
export const useSpotifyAuth = (): number => useSyncExternalStore(subscribeAuth, authSnapshot);
