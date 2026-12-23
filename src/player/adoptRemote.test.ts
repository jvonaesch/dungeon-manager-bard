import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@dungeon-manager/host', () => ({
  oauthRedirectUri: () => 'http://127.0.0.1:1/cb',
  hostPlatform: () => 'desktop',
}));
import { adoptRemotePlayback } from './adoptRemote';
import { createPlayer } from './playerStore';
import { remoteNow } from './spotifyRemote';
import { memoryStorage } from '../test/memoryStorage';
import type { Track } from './types';

const track: Track = { id: 's', provider: 'spotify', title: 'S', url: 'spotify:track:s' };
const backend = () => ({
  load() {},
  play: async () => {},
  pause() {},
  seek() {},
  setVolume() {},
  attach() {},
  on: () => () => {},
});

describe('showing what plays on the Spotify device', () => {
  beforeEach(() => {
    localStorage.setItem(
      'bard.spotify',
      JSON.stringify({ accessToken: 'a', refreshToken: 'r', expiresAt: Date.now() + 3600_000 }),
    );
  });

  it('adopts a playing song, and a paused one only when asked for it', async () => {
    const p = createPlayer(backend, memoryStorage());
    expect(await adoptRemotePlayback(p, true, async () => ({ track, position: 3, playing: false }))).toBe(false);
    expect(p.getState().index).toBe(-1);
    expect(await adoptRemotePlayback(p, false, async () => ({ track, position: 3, playing: false }))).toBe(true);
    expect(p.getState()).toMatchObject({ index: 0, playing: false, position: 3 });
  });

  it('does nothing when something is loaded, nothing plays, or Spotify fails', async () => {
    const p = createPlayer(backend, memoryStorage());
    expect(await adoptRemotePlayback(p, false, async () => null)).toBe(false);
    expect(
      await adoptRemotePlayback(p, false, async () => {
        throw new Error('429');
      }),
    ).toBe(false);
    p.adopt(track, 0, true);
    const other = vi.fn(async () => ({ track, position: 0, playing: true }));
    expect(await adoptRemotePlayback(p, false, other)).toBe(false);
    expect(other).not.toHaveBeenCalled();
  });
});

describe('remoteNow', () => {
  const item = { id: 's', uri: 'spotify:track:s', name: 'S', duration_ms: 1000, artists: [{ name: 'A' }] };
  it('maps the player state, and ignores another device than the chosen one', async () => {
    const request = (async () => ({
      is_playing: true,
      progress_ms: 2500,
      item,
      device: { id: 'd1', name: 'Phone' },
    })) as never;
    expect(await remoteNow(request, '')).toMatchObject({ playing: true, position: 2.5, track: { title: 'S' } });
    expect(await remoteNow(request, 'd1')).not.toBeNull();
    expect(await remoteNow(request, 'd2')).toBeNull();
    expect(await remoteNow((async () => undefined) as never, '')).toBeNull();
  });
});
