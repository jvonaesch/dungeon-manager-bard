import { describe, expect, it } from 'vitest';
import { titleOfFile, tracksFromFiles } from './local';
import {
  accessToken,
  acceptAnswer,
  activeClientId,
  beginLogin,
  challengeOf,
  completeLogin,
  DEFAULT_CLIENT_ID,
  describeSpotifyError,
  redirectProblem,
  redirectUri,
  missingScopes,
  reasonOf,
  SpotifyError,
  neededScopes,
  setClientId,
  spotifyAuth,
  spotifyRequest,
  spotifyLogout,
} from './spotify';
import { PROVIDERS } from '.';
import { memoryStorage } from '../test/memoryStorage';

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
    const url = new URL(await beginLogin('http://127.0.0.1/cb', store));
    expect(url.searchParams.get('client_id')).toBe(DEFAULT_CLIENT_ID);
    expect(url.searchParams.get('scope')).toBe(neededScopes().join(' '));
    expect(url.searchParams.get('code_challenge_method')).toBe('S256');
    expect(spotifyAuth(store)).toBe('signed-out');
    const fetchFn = (async () =>
      new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 3600 }))) as typeof fetch;
    await completeLogin('code', 'http://127.0.0.1/cb', store, fetchFn);
    expect(spotifyAuth(store)).toBe('signed-in');
    spotifyLogout(store);
    expect(spotifyAuth(store)).toBe('signed-out');
  });

  it('refuses a code without a started login', async () => {
    await expect(completeLogin('c', 'x', memoryStorage())).rejects.toThrow('No login');
  });
});

describe('client ID', () => {
  it('uses the built-in one unless the user sets their own', async () => {
    const store = memoryStorage();
    expect(activeClientId(store)).toBe(DEFAULT_CLIENT_ID);
    const mine = 'a'.repeat(32);
    setClientId(`  ${mine} `, store);
    expect(activeClientId(store)).toBe(mine);
    expect(new URL(await beginLogin('http://127.0.0.1/cb', store)).searchParams.get('client_id')).toBe(mine);
    setClientId('', store);
    expect(activeClientId(store)).toBe(DEFAULT_CLIENT_ID);
  });

  it('rejects and ignores values that are no client ID', () => {
    const store = memoryStorage();
    expect(() => setClientId('jvonaesch', store)).toThrow(/not a Spotify client ID/);
    // A value an older version saved:
    store.setItem('bard.spotify', JSON.stringify({ clientId: 'jvonaesch' }));
    expect(activeClientId(store)).toBe(DEFAULT_CLIENT_ID);
  });
});

describe('redirect URI', () => {
  const loc = (origin: string, hostname: string) => ({ origin, hostname, pathname: '/app/' });
  it('keeps the address of an https localhost (the Android app) as it is', () => {
    expect(redirectUri(loc('https://localhost', 'localhost'))).toBe('https://localhost/app/');
  });
  it('never uses localhost over http', () => {
    expect(redirectUri(loc('http://localhost:5173', 'localhost'))).toBe('http://127.0.0.1:5173/app/');
    expect(redirectUri(loc('https://dm.example', 'dm.example'))).toBe('https://dm.example/app/');
  });
  it('accepts only https and loopback', () => {
    expect(redirectProblem('https://dm.example/')).toBe('');
    expect(redirectProblem('http://127.0.0.1:5173/')).toBe('');
    expect(redirectProblem('http://dm.example/')).not.toBe('');
  });
});

describe('errors and refresh', () => {
  it('explains 403, 429 and 401', () => {
    expect(describeSpotifyError(403)).toMatch(/development mode.*5 allowlisted users.*Premium/s);
    expect(describeSpotifyError(429, { reason: 'QUOTA_EXCEEDED' })).toMatch(/quota/);
    expect(describeSpotifyError(429, {}, '7')).toMatch(/in 7 seconds/);
    expect(describeSpotifyError(401)).toMatch(/Log in again/);
    expect(describeSpotifyError(503)).toMatch(/trouble/);
  });

  async function signedIn(expiresAt: number) {
    const store = memoryStorage();
    await beginLogin('http://127.0.0.1/cb', store);
    const ok = (async () =>
      new Response(JSON.stringify({ access_token: 'a1', refresh_token: 'r1', expires_in: 3600 }))) as typeof fetch;
    await completeLogin('c', 'http://127.0.0.1/cb', store, ok);
    const saved = JSON.parse(store.getItem('bard.spotify')!);
    store.setItem('bard.spotify', JSON.stringify({ ...saved, expiresAt }));
    return store;
  }

  it('returns a fresh token as it is and refreshes an expiring one', async () => {
    const fresh = await signedIn(Date.now() + 3_600_000);
    expect(await accessToken(fresh, (() => Promise.reject(new Error('no call'))) as typeof fetch)).toBe('a1');
    const old = await signedIn(Date.now() + 1000);
    const refreshed = (async () =>
      new Response(JSON.stringify({ access_token: 'a2', expires_in: 3600 }))) as typeof fetch;
    expect(await accessToken(old, refreshed)).toBe('a2');
    expect(spotifyAuth(old)).toBe('signed-in');
  });

  it('logs out with a message when the refresh fails', async () => {
    const old = await signedIn(Date.now() + 1000);
    const failed = (async () => new Response('{}', { status: 400 })) as typeof fetch;
    await expect(accessToken(old, failed)).rejects.toThrow(/logged out/);
    expect(spotifyAuth(old)).toBe('signed-out');
  });
});

describe('scopes and API requests', () => {
  async function login(scope: string | undefined) {
    const store = memoryStorage();
    await beginLogin('http://127.0.0.1/cb', store);
    const ok = (async () =>
      new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 3600, scope }))) as typeof fetch;
    await completeLogin('c', 'http://127.0.0.1/cb', store, ok);
    return store;
  }

  it('asks for another login when scopes are missing', async () => {
    expect(missingScopes(await login(undefined))).toEqual(neededScopes());
    expect(missingScopes(await login(neededScopes().join(' ')))).toEqual([]);
    expect(missingScopes(await login('streaming'))).toContain('user-library-read');
  });

  it('sends the token and retries one short rate limit', async () => {
    const store = await login(neededScopes().join(' '));
    const seen: string[] = [];
    let calls = 0;
    const fetchFn = (async (url: string, init: RequestInit) => {
      seen.push(`${url} ${(init.headers as Record<string, string>).Authorization}`);
      return calls++ === 0
        ? new Response('{}', { status: 429, headers: { 'Retry-After': '0.01' } })
        : new Response('{"ok":true}');
    }) as unknown as typeof fetch;
    expect(await spotifyRequest('/me/tracks', {}, store, fetchFn)).toEqual({ ok: true });
    expect(seen).toEqual([
      'https://api.spotify.com/v1/me/tracks Bearer a',
      'https://api.spotify.com/v1/me/tracks Bearer a',
    ]);
  });

  it('accepts the empty or plain-text answers of the player endpoints (pause, seek, volume)', async () => {
    const store = await login(neededScopes().join(' '));
    for (const body of ['', 'xx', '  ']) {
      const answer = (async () => new Response(body, { status: 200 })) as typeof fetch;
      await expect(spotifyRequest('/me/player/pause', { method: 'PUT' }, store, answer)).resolves.toBeUndefined();
    }
    const json = (async () => new Response('{"a":1}')) as typeof fetch;
    await expect(spotifyRequest('/x', {}, store, json)).resolves.toEqual({ a: 1 });
  });

  const quotaAnswer = () =>
    new Response('{"error":{"status":429,"message":"Too many requests","reason":"QUOTA_EXCEEDED"}}', {
      status: 429,
      headers: { 'Retry-After': '120' },
    });

  it('stops at a spent quota, shows the "temporarily unavailable" message and sends nothing until Retry-After has passed', async () => {
    const store = await login(neededScopes().join(' '));
    let calls = 0;
    const quota = (async () => (calls++, quotaAnswer())) as unknown as typeof fetch;
    const failed = await spotifyRequest('/x', {}, store, quota).catch((e: unknown) => e);
    expect(failed).toBeInstanceOf(SpotifyError);
    expect(failed).toMatchObject({ status: 429, reason: 'QUOTA_EXCEEDED', retryAfter: 120 });
    expect((failed as Error).message).toMatch(/temporarily unavailable/);
    expect(calls).toBe(1);
    // Blocked: no further request leaves, whatever the endpoint.
    await expect(spotifyRequest('/y', {}, store, quota)).rejects.toThrow(/temporarily unavailable/);
    expect(calls).toBe(1);
  });

  it('retries a rate limit (429 without a reason) three times at most, then fails', async () => {
    const store = await login(neededScopes().join(' '));
    let calls = 0;
    const limited = (async () => (
      calls++,
      new Response('{"error":{"status":429}}', { status: 429, headers: { 'Retry-After': '0' } })
    )) as unknown as typeof fetch;
    await expect(spotifyRequest('/x', {}, store, limited)).rejects.toMatchObject({ status: 429, reason: '' });
    expect(calls).toBe(4); // the first try and three retries
  });

  it('finds the reason where Spotify puts it: error.reason', () => {
    expect(reasonOf({ error: { reason: 'NO_ACTIVE_DEVICE' } })).toBe('NO_ACTIVE_DEVICE');
    expect(reasonOf({ error: { status: 429 } })).toBe('');
    expect(reasonOf(undefined)).toBe('');
  });
});

describe('login answer', () => {
  const ok = (async () =>
    new Response(JSON.stringify({ access_token: 'a', refresh_token: 'r', expires_in: 3600 }))) as typeof fetch;

  it('sends a state and accepts only the answer that carries it', async () => {
    const store = memoryStorage();
    const state = new URL(await beginLogin('http://127.0.0.1/cb', store)).searchParams.get('state')!;
    expect(state.length).toBeGreaterThan(10);
    await expect(
      acceptAnswer(new URLSearchParams({ code: 'c', state: 'other' }), 'http://127.0.0.1/cb', store, ok),
    ).rejects.toThrow(/did not match/);
    await acceptAnswer(new URLSearchParams({ code: 'c', state }), 'http://127.0.0.1/cb', store, ok);
    expect(spotifyAuth(store)).toBe('signed-in');
    // The state is used up: replaying the answer fails.
    await expect(
      acceptAnswer(new URLSearchParams({ code: 'c', state }), 'http://127.0.0.1/cb', store, ok),
    ).rejects.toThrow(/did not match/);
  });

  it('explains a cancelled login and a missing code', async () => {
    const store = memoryStorage();
    await beginLogin('http://127.0.0.1/cb', store);
    await expect(acceptAnswer(new URLSearchParams({ error: 'access_denied' }), 'x', store)).rejects.toThrow(
      /cancelled/,
    );
    await expect(acceptAnswer(new URLSearchParams(), 'x', store)).rejects.toThrow(/no login code/);
  });
});

describe('registry', () => {
  it('lists local files and Spotify', () => {
    expect(PROVIDERS.map((p) => p.id)).toEqual(['local', 'spotify']);
  });
});
