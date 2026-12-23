import { spotifyAuth, subscribeAuth } from '../providers/spotify';
import { player as appPlayer, type Player } from './playerStore';
import { remoteNow } from './spotifyRemote';
import { sdkPlayerAvailable } from './spotifyMode';

/**
 * Shows what already plays on the user's Spotify device (their phone or computer app) as the current song of an
 * empty player, so the bar and the playing page are there before anything is started in Bard. Only where Spotify is
 * remote controlled (not in the browser build, where Bard is the player). With `onlyPlaying` a paused song is left
 * alone: that is for later checks, so a song the user stopped here does not come back. Failures stay silent: this is
 * a convenience, and every request counts against Spotify's shared quota.
 */
export async function adoptRemotePlayback(
  p: Player = appPlayer,
  onlyPlaying = false,
  now: typeof remoteNow = remoteNow,
): Promise<boolean> {
  if (sdkPlayerAvailable() || spotifyAuth() !== 'signed-in' || p.getState().index >= 0) return false;
  try {
    const found = await now();
    // Something may have been started here while Spotify answered.
    if (!found || (onlyPlaying && !found.playing) || p.getState().index >= 0) return false;
    p.adopt(found.track, found.position, found.playing);
    return true;
  } catch {
    return false;
  }
}

/** Looks once now, again when the login finishes and when the app comes back to the front (at most every 30 s). */
export function watchRemotePlayback(p: Player = appPlayer): () => void {
  let last = 0;
  const check = (onlyPlaying: boolean) => {
    if (Date.now() - last < 30_000 && onlyPlaying) return;
    last = Date.now();
    void adoptRemotePlayback(p, onlyPlaying);
  };
  let signedIn = spotifyAuth() === 'signed-in';
  if (signedIn) check(false);
  const stopAuth = subscribeAuth(() => {
    const now = spotifyAuth() === 'signed-in';
    if (now && !signedIn) check(false);
    signedIn = now;
  });
  const onVisible = () => {
    if (document.visibilityState === 'visible') check(true);
  };
  document.addEventListener('visibilitychange', onVisible);
  return () => {
    stopAuth();
    document.removeEventListener('visibilitychange', onVisible);
  };
}
