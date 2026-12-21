import type { Track } from '../player/types';
import { spotifyRequest } from './spotify';

/** One page of a list, with the offset of the next page (null at the end). */
export interface Page<T> {
  items: T[];
  total: number;
  next: number | null;
}

export type ItemKind = 'liked' | 'playlist' | 'album' | 'artist';

/** Something in the library that gets a panel: a playlist, album or artist (or the liked songs). */
export interface LibraryItem {
  kind: ItemKind;
  id: string;
  title: string;
  subtitle?: string;
  image?: string;
}

/** What the UI needs from the library; tests pass a fake. */
export interface LibraryApi {
  list(kind: Exclude<ItemKind, 'liked'>): Promise<LibraryItem[]>;
  /** The tracks of a liked-songs, playlist or album item. */
  tracks(item: LibraryItem, offset: number): Promise<Page<Track>>;
  /** The releases of an artist item. */
  artistAlbums(item: LibraryItem): Promise<LibraryItem[]>;
}

export const LIKED_SONGS: LibraryItem = { kind: 'liked', id: 'liked', title: 'Liked Songs', subtitle: 'Playlist' };

const LIMIT = 50;
/** Never fetch more than this many pages of one list. */
const MAX_PAGES = 10;

interface ApiImage {
  url: string;
  width?: number | null;
}

/** The smallest image at least `min` px wide (images come sorted large to small), else the largest. */
export function pickImage(images: ApiImage[] | undefined, min: number): string | undefined {
  if (!images?.length) return undefined;
  return ([...images].reverse().find((i) => (i.width ?? min) >= min) ?? images[0]).url;
}

interface ApiTrack {
  id?: string | null;
  uri?: string;
  name?: string;
  type?: string;
  is_local?: boolean;
  is_playable?: boolean;
  duration_ms?: number;
  artists?: { name: string }[];
  album?: { name?: string; images?: ApiImage[] };
}

/**
 * A playable track from the API's shape, or null for what Bard leaves out: Spotify's local files (`is_local`), podcast
 * episodes, removed items and tracks that cannot be played in the user's market. Tracks of an album listing carry no
 * album of their own: pass it as `album`.
 */
export function trackFromApi(t: ApiTrack | null | undefined, album?: { name: string; image?: string }): Track | null {
  if (!t || !t.id || !t.uri || t.is_local || t.type === 'episode' || t.is_playable === false) return null;
  return {
    id: t.id,
    provider: 'spotify',
    title: t.name ?? t.uri,
    artist: t.artists?.map((a) => a.name).join(', ') || undefined,
    album: t.album?.name ?? album?.name,
    image: pickImage(t.album?.images, 80) ?? album?.image,
    duration: t.duration_ms === undefined ? undefined : t.duration_ms / 1000,
    url: t.uri,
  };
}

interface ApiPage<T> {
  items?: T[];
  total?: number;
  next?: string | null;
}

function page<A, T>(raw: ApiPage<A>, offset: number, pick: (a: A) => T | null): Page<T> {
  const items = (raw.items ?? []).flatMap((a) => pick(a) ?? []);
  return { items, total: raw.total ?? 0, next: raw.next ? offset + (raw.items?.length ?? LIMIT) : null };
}

type Get = <T>(path: string) => Promise<T>;
const defaultGet: Get = (path) => spotifyRequest(path);

/** Follows `next` offsets until the end (or the page cap). */
async function all<T>(fetchPage: (offset: number) => Promise<Page<T>>): Promise<T[]> {
  const items: T[] = [];
  let offset: number | null = 0;
  for (let n = 0; offset !== null && n < MAX_PAGES; n++) {
    const result: Page<T> = await fetchPage(offset);
    items.push(...result.items);
    offset = result.next;
  }
  return items;
}

const year = (date?: string) => date?.slice(0, 4);

interface ApiAlbum {
  id: string;
  name: string;
  images?: ApiImage[];
  artists?: { name: string }[];
  release_date?: string;
}

const albumItem = (a: ApiAlbum): LibraryItem => ({
  kind: 'album',
  id: a.id,
  title: a.name,
  subtitle: [year(a.release_date), a.artists?.map((x) => x.name).join(', ')].filter(Boolean).join(' · ') || 'Album',
  image: pickImage(a.images, 300),
});

/** The user's liked songs. */
export async function savedTracks(offset = 0, get: Get = defaultGet): Promise<Page<Track>> {
  const raw = await get<ApiPage<{ track: ApiTrack }>>(`/me/tracks?limit=${LIMIT}&offset=${offset}`);
  return page(raw, offset, (i) => trackFromApi(i.track));
}

/** The user's playlists (their own and the ones they follow). */
export async function playlists(offset = 0, get: Get = defaultGet): Promise<Page<LibraryItem>> {
  const raw = await get<
    ApiPage<{
      id: string;
      name: string;
      images?: ApiImage[] | null;
      owner?: { display_name?: string };
      tracks?: { total?: number };
      items?: { total?: number };
    }>
  >(`/me/playlists?limit=${LIMIT}&offset=${offset}`);
  return page(raw, offset, (p) => ({
    kind: 'playlist' as const,
    id: p.id,
    title: p.name,
    // Spotify is renaming the playlist's `tracks` to `items`: read either.
    subtitle: [p.owner?.display_name && `By ${p.owner.display_name}`, count(p.items?.total ?? p.tracks?.total)]
      .filter(Boolean)
      .join(' · '),
    image: pickImage(p.images ?? undefined, 300),
  }));
}

const count = (n?: number) => (n === undefined ? undefined : `${n} song${n === 1 ? '' : 's'}`);

/** The tracks of one playlist. */
export async function playlistTracks(id: string, offset = 0, get: Get = defaultGet): Promise<Page<Track>> {
  const raw = await get<ApiPage<{ item?: ApiTrack | null; track?: ApiTrack | null }>>(
    `/playlists/${encodeURIComponent(id)}/items?limit=${LIMIT}&offset=${offset}`,
  );
  return page(raw, offset, (i) => trackFromApi(i.item ?? i.track));
}

/** The albums the user saved. */
export async function savedAlbums(offset = 0, get: Get = defaultGet): Promise<Page<LibraryItem>> {
  const raw = await get<ApiPage<{ album: ApiAlbum }>>(`/me/albums?limit=${LIMIT}&offset=${offset}`);
  return page(raw, offset, (i) => (i.album ? albumItem(i.album) : null));
}

/** The artists the user follows (cursor paged by Spotify; followed here until the end or the page cap). */
export async function followedArtists(get: Get = defaultGet): Promise<LibraryItem[]> {
  const items: LibraryItem[] = [];
  let after = '';
  for (let n = 0; n < MAX_PAGES; n++) {
    const raw = await get<{
      artists?: {
        items?: { id: string; name: string; images?: ApiImage[] }[];
        cursors?: { after?: string | null };
      };
    }>(`/me/following?type=artist&limit=${LIMIT}${after ? `&after=${encodeURIComponent(after)}` : ''}`);
    for (const a of raw.artists?.items ?? [])
      items.push({ kind: 'artist', id: a.id, title: a.name, subtitle: 'Artist', image: pickImage(a.images, 300) });
    after = raw.artists?.cursors?.after ?? '';
    if (!after) break;
  }
  return items;
}

/** An artist's albums and singles. */
export async function artistAlbums(id: string, offset = 0, get: Get = defaultGet): Promise<Page<LibraryItem>> {
  const raw = await get<ApiPage<ApiAlbum>>(
    `/artists/${encodeURIComponent(id)}/albums?include_groups=album,single&limit=${LIMIT}&offset=${offset}`,
  );
  return page(raw, offset, albumItem);
}

/** The tracks of one album; they come without album information, which the album item supplies. */
export async function albumTracks(item: LibraryItem, offset = 0, get: Get = defaultGet): Promise<Page<Track>> {
  const raw = await get<ApiPage<ApiTrack>>(
    `/albums/${encodeURIComponent(item.id)}/tracks?limit=${LIMIT}&offset=${offset}`,
  );
  return page(raw, offset, (t) => trackFromApi(t, { name: item.title, image: item.image }));
}

/** The real library, read through the Web API. */
export const libraryApi: LibraryApi = {
  list: (kind) =>
    kind === 'playlist' ? all((o) => playlists(o)) : kind === 'album' ? all((o) => savedAlbums(o)) : followedArtists(),
  tracks: (item, offset) =>
    item.kind === 'liked'
      ? savedTracks(offset)
      : item.kind === 'playlist'
        ? playlistTracks(item.id, offset)
        : albumTracks(item, offset),
  artistAlbums: (item) => all((o) => artistAlbums(item.id, o)),
};
