import { describe, expect, it } from 'vitest';
import {
  albumTracks,
  artistAlbums,
  followedArtists,
  playlists,
  playlistTracks,
  savedAlbums,
  savedTracks,
  trackFromApi,
} from './spotifyLibrary';

const api = (over: object = {}) => ({
  id: 't1',
  uri: 'spotify:track:t1',
  name: 'Song',
  duration_ms: 187000,
  artists: [{ name: 'A' }, { name: 'B' }],
  album: {
    name: 'Album',
    images: [
      { url: 'big', width: 640 },
      { url: 'mid', width: 300 },
      { url: 'tiny', width: 64 },
    ],
  },
  ...over,
});

describe('Spotify library', () => {
  it('maps a track and leaves out what cannot be played', () => {
    expect(trackFromApi(api())).toMatchObject({
      id: 't1',
      provider: 'spotify',
      title: 'Song',
      artist: 'A, B',
      album: 'Album',
      duration: 187,
      url: 'spotify:track:t1',
      image: 'mid',
    });
    expect(trackFromApi(api({ is_local: true }))).toBeNull();
    expect(trackFromApi(api({ type: 'episode' }))).toBeNull();
    expect(trackFromApi(api({ is_playable: false }))).toBeNull();
    expect(trackFromApi(api({ id: null }))).toBeNull();
    expect(trackFromApi(null)).toBeNull();
  });

  it('pages liked songs and skips local files', async () => {
    const get = (async (path: string) => {
      expect(path).toBe('/me/tracks?limit=50&offset=50');
      return { items: [{ track: api() }, { track: api({ id: 'l', is_local: true }) }], total: 120, next: 'more' };
    }) as never;
    const page = await savedTracks(50, get);
    expect(page.items.map((t) => t.id)).toEqual(['t1']);
    expect(page).toMatchObject({ total: 120, next: 52 });
  });

  it('lists playlists and reads either field name for the size', async () => {
    const get = (async () => ({
      items: [
        { id: 'p1', name: 'Tavern', owner: { display_name: 'Me' }, tracks: { total: 3 } },
        { id: 'p2', name: 'Boss', items: { total: 9 } },
      ],
      total: 2,
      next: null,
    })) as never;
    const page = await playlists(0, get);
    expect(page.items.map((p) => [p.title, p.subtitle])).toEqual([
      ['Tavern', 'By Me · 3 songs'],
      ['Boss', '9 songs'],
    ]);
    expect(page.next).toBeNull();
  });

  it('reads playlist entries under `item` or `track`', async () => {
    const get = (async (path: string) => {
      expect(path).toContain('/playlists/p%201/items');
      return {
        items: [{ item: api() }, { track: api({ id: 't2', uri: 'spotify:track:t2' }) }, { item: null }],
        total: 3,
      };
    }) as never;
    expect((await playlistTracks('p 1', 0, get)).items.map((t) => t.id)).toEqual(['t1', 't2']);
  });

  it("lists saved albums, followed artists (cursor paged) and an artist's releases", async () => {
    const album = {
      id: 'a1',
      name: 'Alb',
      release_date: '2020-05-01',
      artists: [{ name: 'Ar' }],
      images: [{ url: 'cov', width: 640 }],
    };
    expect((await savedAlbums(0, (async () => ({ items: [{ album }], total: 1 })) as never)).items[0]).toMatchObject({
      kind: 'album',
      title: 'Alb',
      subtitle: '2020 · Ar',
      image: 'cov',
    });

    const paths: string[] = [];
    const get = (async (path: string) => {
      paths.push(path);
      return paths.length === 1
        ? { artists: { items: [{ id: 'x', name: 'X' }], cursors: { after: 'c1' } } }
        : { artists: { items: [{ id: 'y', name: 'Y' }], cursors: { after: null } } };
    }) as never;
    expect((await followedArtists(get)).map((a) => a.title)).toEqual(['X', 'Y']);
    expect(paths[1]).toContain('after=c1');

    const rel = await artistAlbums('x', 0, (async () => ({ items: [album], total: 1 })) as never);
    expect(rel.items[0].id).toBe('a1');
  });

  it('gives album tracks the cover and name of their album', async () => {
    const get = (async () => ({ items: [{ id: 't', uri: 'spotify:track:t', name: 'Tr' }], total: 1 })) as never;
    const page = await albumTracks({ kind: 'album', id: 'a', title: 'Alb', image: 'cov' }, 0, get);
    expect(page.items[0]).toMatchObject({ album: 'Alb', image: 'cov' });
  });
});
