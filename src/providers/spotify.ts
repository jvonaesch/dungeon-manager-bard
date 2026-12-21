import type { MusicProvider, ProviderAuth } from '../player/types';

/**
 * Spotify login (authorization code flow with PKCE, so no client secret is needed: the user registers an app at
 * developer.spotify.com and pastes its client ID). Only the login is built (the tab has the button); playback needs the Web Playback SDK
 * (Spotify Premium) and comes later. See DOCS.md#Providers
 */
const AUTHORIZE = 'https://accounts.spotify.com/authorize';
const TOKEN = 'https://accounts.spotify.com/api/token';
const SCOPES = [
  'streaming',
  'user-read-email',
  'user-read-private',
  'user-modify-playback-state',
  'user-read-playback-state',
];

const KEY = 'bard.spotify';

interface Stored {
  clientId?: string;
  verifier?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
}

function read(store: Storage): Stored {
  try {
    return JSON.parse(store.getItem(KEY) ?? '{}') as Stored;
  } catch {
    return {};
  }
}
const write = (store: Storage, patch: Stored) => store.setItem(KEY, JSON.stringify({ ...read(store), ...patch }));

const base64url = (bytes: Uint8Array) =>
  btoa(String.fromCharCode(...bytes))
    .replace(/\+/g, '-')
    .replace(/\//g, '_')
    .replace(/=+$/, '');

export function randomVerifier(length = 64): string {
  return base64url(crypto.getRandomValues(new Uint8Array(length))).slice(0, 128);
}

export async function challengeOf(verifier: string): Promise<string> {
  return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(verifier))));
}

/** Builds the URL to send the user to, and remembers the verifier for `completeLogin`. */
export async function beginLogin(
  clientId: string,
  redirectUri: string,
  store: Storage = localStorage,
): Promise<string> {
  const verifier = randomVerifier();
  write(store, { clientId, verifier });
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirectUri,
    code_challenge_method: 'S256',
    code_challenge: await challengeOf(verifier),
    scope: SCOPES.join(' '),
  });
  return `${AUTHORIZE}?${params}`;
}

/** Exchanges the `code` Spotify appended to the redirect URI for tokens. */
export async function completeLogin(
  code: string,
  redirectUri: string,
  store: Storage = localStorage,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const { clientId, verifier } = read(store);
  if (!clientId || !verifier) throw new Error('No login in progress.');
  const res = await fetchFn(TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      client_id: clientId,
      grant_type: 'authorization_code',
      code,
      redirect_uri: redirectUri,
      code_verifier: verifier,
    }),
  });
  if (!res.ok) throw new Error(`Spotify refused the login (${res.status}).`);
  const t = (await res.json()) as { access_token: string; refresh_token?: string; expires_in: number };
  write(store, {
    accessToken: t.access_token,
    refreshToken: t.refresh_token,
    expiresAt: Date.now() + t.expires_in * 1000,
    verifier: undefined,
  });
}

/** The redirect URI to register in the Spotify app: the page the app is served from. */
export function redirectUri(loc: Pick<Location, 'origin' | 'pathname'> = location): string {
  return `${loc.origin}${loc.pathname}`;
}

export function savedClientId(store: Storage = localStorage): string {
  return read(store).clientId ?? '';
}

/** Sends the browser to Spotify's login page (the app reloads on return, see `finishLoginFromUrl`). */
export async function startLogin(clientId: string, store: Storage = localStorage): Promise<void> {
  location.assign(await beginLogin(clientId.trim(), redirectUri(), store));
}

/**
 * Call once at start-up: when the page was opened by Spotify's redirect (`?code=…`) and a login is in progress, it
 * finishes the login and removes the code from the address. Returns whether a login was completed.
 */
export async function finishLoginFromUrl(store: Storage = localStorage): Promise<boolean> {
  const url = new URL(location.href);
  const code = url.searchParams.get('code');
  if (!code || !read(store).verifier) return false;
  url.searchParams.delete('code');
  url.searchParams.delete('state');
  history.replaceState(null, '', url);
  try {
    await completeLogin(code, redirectUri(), store);
    return true;
  } catch {
    return false;
  }
}

export function spotifyAuth(store: Storage = localStorage): ProviderAuth {
  const { accessToken, refreshToken } = read(store);
  return accessToken || refreshToken ? 'signed-in' : 'signed-out';
}

export function spotifyLogout(store: Storage = localStorage) {
  write(store, { accessToken: undefined, refreshToken: undefined, expiresAt: undefined, verifier: undefined });
}

export const spotifyProvider: MusicProvider = {
  id: 'spotify',
  name: 'Spotify',
  auth: () => spotifyAuth(),
  playable: false,
  note: 'Playback (Web Playback SDK, Premium) is not built yet.',
};
