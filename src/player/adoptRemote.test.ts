import { beforeEach, describe, expect, it, vi } from 'vitest';

vi.mock('@dungeon-manager/host', () => ({
  oauthRedirectUri: () => 'http://127.0.0.1:1/cb',
  hostPlatform: () => 'desktop',
}));
import { adoptRemotePlayback } from './adoptRemote';
import { createPlayer } from './playerStore';
import { remoteNow } from './spotifyRemote';
import { plainOrderStorage } from '../test/memoryStorage';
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
    const p = createPlayer(backend, plainOrderStorage());
    expect(await adoptRemotePlayback(p, true, async () => ({ track, position: 3, playing: false, upcoming: [] }))).toBe(
      false,
    );
    expect(p.getState().index).toBe(-1);
    expect(
      await adoptRemotePlayback(p, false, async () => ({ track, position: 3, playing: false, upcoming: [] })),
    ).toBe(true);
    expect(p.getState()).toMatchObject({ index: 0, playing: false, position: 3 });
  });

  it('does nothing when something is loaded, nothing plays, or Spotify fails', async () => {
    const p = createPlayer(backend, plainOrderStorage());
    expect(await adoptRemotePlayback(p, false, async () => null)).toBe(false);
    expect(
      await adoptRemotePlayback(p, false, async () => {
        throw new Error('429');
      }),
    ).toBe(false);
    await p.playQueue([
      { ...track, provider: 'local', url: 'u' },
      { ...track, id: 'x', provider: 'local', url: 'v' },
    ]);
    const other = vi.fn(async () => ({ track, position: 0, playing: true, upcoming: [] }));
    expect(await adoptRemotePlayback(p, false, other)).toBe(false);
    expect(other).not.toHaveBeenCalled();
  });

  it("shows Spotify's own queue as Next up, also later for a song with nothing to come", async () => {
    const song = (n: number): Track => ({ id: `${n}`, provider: 'spotify', title: `S${n}`, url: `spotify:track:${n}` });
    const p = createPlayer(backend, plainOrderStorage());
    await adoptRemotePlayback(p, false, async () => ({
      track: song(1),
      position: 0,
      playing: true,
      upcoming: [song(2), song(3)],
    }));
    expect(p.getState().queue.map((t) => t.id)).toEqual(['1', '2', '3']);
    expect(p.getState().queue[1].queued).toBe(false);
    // Another app started a new list: only the song that plays here with nothing to come is filled up.
    const q = createPlayer(backend, plainOrderStorage());
    q.adopt(song(1), 0, true);
    await adoptRemotePlayback(q, false, async () => ({
      track: song(1),
      position: 5,
      playing: true,
      upcoming: [song(4)],
    }));
    expect(q.getState().queue.map((t) => t.id)).toEqual(['1', '4']);
    // A different song plays on the device than here: left alone.
    const r = createPlayer(backend, plainOrderStorage());
    r.adopt(song(1), 0, true);
    await adoptRemotePlayback(r, false, async () => ({
      track: song(9),
      position: 0,
      playing: true,
      upcoming: [song(4)],
    }));
    expect(r.getState().queue).toHaveLength(1);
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
    const withQueue = (async (path: string) =>
      path === '/me/player/queue'
        ? {
            queue: [
              { ...item, id: 'n', uri: 'spotify:track:n', name: 'N' },
              { id: 'e', uri: 'spotify:episode:e', type: 'episode' },
            ],
          }
        : { is_playing: true, progress_ms: 0, item }) as never;
    expect((await remoteNow(withQueue, ''))?.upcoming.map((t) => t.title)).toEqual(['N']);
    const failing = (async (path: string) => {
      if (path === '/me/player/queue') throw new Error('403');
      return { is_playing: true, progress_ms: 0, item };
    }) as never;
    expect((await remoteNow(failing, ''))?.upcoming).toEqual([]);
    expect(await remoteNow(request, 'd1')).not.toBeNull();
    expect(await remoteNow(request, 'd2')).toBeNull();
    expect(await remoteNow((async () => undefined) as never, '')).toBeNull();
  });
});
