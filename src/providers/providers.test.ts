import { describe, expect, it } from 'vitest';
import { titleOfFile, tracksFromFiles } from './local';
import { beginLogin, challengeOf, completeLogin, spotifyAuth, spotifyLogout } from './spotify';
import { PROVIDERS } from '.';

function memoryStorage(): Storage {
  const m = new Map<string, string>();
  return {
    getItem: (k) => m.get(k) ?? null,
    setItem: (k, v) => void m.set(k, v),
    removeItem: (k) => void m.delete(k),
    clear: () => m.clear(),
    key: () => null,
    get length() {
      return m.size;
    },
  };
}

describe('local files', () => {
  it('keeps audio files, sorted naturally, with titles', () => {
    const files = [new File([''], 'b10.mp3'), new File([''], 'b2.mp3'), new File([''], 'notes.txt')];
    const tracks = tracksFromFiles(files, (f) => `blob:${f.name}`);
    expect(tracks.map((t) => t.title)).toEqual(['b2', 'b10']);
    expect(tracks[0].url).toBe('blob:b2.mp3');
    expect(titleOfFile('a.b.flac')).toBe('a.b');
  });
});

describe('spotify login', () => {
  it('computes the RFC 7636 challenge', async () => {
    expect(await challengeOf('dBjftJeZ4CVP-mB92K27uhbUJU1p1r_wW1gFWFOEjXk')).toBe(
      'E9Melhoa2OwvFrEMTJguCHaoeK1t8URWbuGJSstw-cM',
    );
  });

  it('builds the URL, exchanges the code and signs out', async () => {
    const store = memoryStorage();
    const url = new URL(await beginLogin('cid', 'http://localhost/cb', store));
    expect(url.searchParams.get('client_id')).toBe('cid');
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(spotifyAuth(store)).toBe('signed-out');
    const fetchFn = (async () =>
      new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 3600 }))) as typeof fetch;
    await completeLogin('code', 'http://localhost/cb', store, fetchFn);
    expect(spotifyAuth(store)).toBe('signed-in');
    spotifyLogout(store);
    expect(spotifyAuth(store)).toBe('signed-out');
  });

  it('refuses a code without a started login', async () => {
    await expect(completeLogin('c', 'x', memoryStorage())).rejects.toThrow('No login');
  });
});

describe('registry', () => {
  it('lists local, Spotify, Deezer and YouTube', () => {
    expect(PROVIDERS.map((p) => p.id)).toEqual(['local', 'spotify', 'deezer', 'youtube']);
  });
});
