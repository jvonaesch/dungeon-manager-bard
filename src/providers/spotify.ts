import { beginOAuth, oauthRedirectUri } from '@dungeon-manager/host';
import { sdkPlayerAvailable } from '../player/spotifyMode';
import { hasConsented } from './consent';
import type { MusicProvider, ProviderAuth } from '../player/types';

/**
 * Spotify login: authorization code flow with PKCE, so there is no client secret. Bard ships with the client ID of its
 * Spotify app (`DEFAULT_CLIENT_ID`, a public value); a user can override it with their own app.
 *
 * Until Spotify grants the app extended quota, it is in development mode: only the app owner and up to 5 users added
 * on its User Management page can log in (everybody else gets a 403 after a successful sign-in). `describeSpotifyError`
 * says so. Besides the token endpoint of accounts.spotify.com it calls the Web API (`spotifyRequest`: the library
 * and starting playback); the sound itself comes from the Web Playback SDK (Premium, `player/spotifyBackend.ts`).
 * See DOCS.md#Spotify
 */
export const DEFAULT_CLIENT_ID = '32a0d54868e44981b503aaef2ba9045a';

const AUTHORIZE = 'https://accounts.spotify.com/authorize';
const TOKEN = 'https://accounts.spotify.com/api/token';
/**
 * Least privilege (Spotify's scopes page): only what Bard calls.
 * - `user-library-read`: saved songs and albums; `playlist-read-private`: the user's playlists and their items.
 * - `user-modify-playback-state`: start, pause, seek, volume (both playback modes).
 * - `user-read-playback-state`: devices and the player state (remote control only).
 * - `streaming`: the Web Playback SDK (browser build only).
 * Not asked for: `user-read-email` / `user-read-private` (Personal apps never receive that data),
 * `playlist-read-collaborative` (no Web API endpoint requires it).
 */
export function scopesFor(sdk: boolean): string[] {
  return [
    'user-library-read',
    'playlist-read-private',
    'user-modify-playback-state',
    ...(sdk ? ['streaming'] : ['user-read-playback-state']),
  ];
}

/** The scopes of this build's playback mode. */
export const neededScopes = (): string[] => scopesFor(sdkPlayerAvailable());

const KEY = 'bard.spotify';

/** The UI re-renders when the login state changes (a login finishing in the background, a logout, a failed refresh). */
const authListeners = new Set<() => void>();
let authVersion = 0;
const notifyAuth = () => {
  authVersion++;
  authListeners.forEach((l) => l());
};
export const subscribeAuth = (l: () => void) => {
  authListeners.add(l);
  return () => void authListeners.delete(l);
};
export const authSnapshot = () => authVersion;

interface Stored {
  /** The user's own client ID (override); empty means the built-in one. */
  clientId?: string;
  /** The client ID the login in progress or the tokens belong to (needed to refresh). */
  usedClientId?: string;
  verifier?: string;
  /** Sent with the login and checked when it comes back. */
  state?: string;
  accessToken?: string;
  refreshToken?: string;
  expiresAt?: number;
  /** The scopes Spotify granted, space separated. */
  scope?: string;
  /** After a quota error (429 `QUOTA_EXCEEDED`): no requests before this time (ms since 1970). */
  quotaUntil?: number;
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

/** The `reason` of an error body: Spotify sends `{ "error": { "status": 429, "message": …, "reason": "QUOTA_EXCEEDED" } }`. */
export function reasonOf(body: unknown): string {
  const r = (body as { error?: { reason?: unknown } })?.error?.reason ?? (body as { reason?: unknown })?.reason;
  return typeof r === 'string' ? r : '';
}

/** A readable message for a failed Spotify request (token endpoint or Web API). */
export function describeSpotifyError(status: number, body?: unknown, retryAfter?: string | null): string {
  const reason = reasonOf(body);
  const detail =
    (body as { error_description?: unknown })?.error_description ??
    (body as { error?: { message?: unknown } })?.error?.message;
  switch (status) {
    case 400:
      return `Spotify refused the request${typeof detail === 'string' ? `: ${detail}` : ''}. Try logging in again.`;
    case 401:
      return 'The Spotify login expired. Log in again.';
    case 403:
      if (reason === 'PREMIUM_REQUIRED') return 'Controlling playback needs Spotify Premium.';
      return (
        'Spotify refused access (403). Likely causes: this Spotify app is still in development mode, where only its owner ' +
        'and up to 5 allowlisted users can log in until Spotify grants extended quota; the app owner has no Spotify ' +
        'Premium; a permission (scope) is missing; or playback was requested without Premium.'
      );
    case 429:
      return reason === 'QUOTA_EXCEEDED'
        ? 'This feature is temporarily unavailable: the Spotify app has used up its request quota. Try again later.'
        : `Spotify is rate limiting this app. Try again${retryAfter ? ` in ${retryAfter} seconds` : ' in a moment'}.`;
    case 404:
      return reason === 'NO_ACTIVE_DEVICE'
        ? 'No Spotify device is active. Open Spotify on your phone or computer, play something there once, then try again (or pick a device in the settings).'
        : 'Spotify could not find that (404).';
    default:
      return status >= 500
        ? `Spotify is having trouble (${status}). Try again later.`
        : `Spotify answered ${status}${typeof detail === 'string' ? `: ${detail}` : ''}.`;
  }
}

/** A failed Spotify request: the readable message plus what the caller may need to react (status, `reason`, `Retry-After`). */
export class SpotifyError extends Error {
  constructor(
    message: string,
    readonly status: number,
    readonly reason: string,
    /** Seconds from `Retry-After`, or null when absent or not a number. */
    readonly retryAfter: number | null,
  ) {
    super(message);
  }
}

async function failure(res: Response): Promise<Error> {
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = undefined;
  }
  const retryAfter = Number(res.headers.get('Retry-After') ?? NaN);
  return new SpotifyError(
    describeSpotifyError(res.status, body, res.headers.get('Retry-After')),
    res.status,
    reasonOf(body),
    Number.isFinite(retryAfter) && retryAfter >= 0 ? retryAfter : null,
  );
}

/**
 * The address Spotify sends the user back to, which must be registered in the Spotify app. Spotify allows https
 * addresses and loopback ones with an IP (`http://127.0.0.1:PORT/path`); `localhost` is refused, so it becomes
 * 127.0.0.1.
 */
export function redirectUri(loc: Pick<Location, 'origin' | 'pathname' | 'hostname'> = location): string {
  const origin =
    loc.hostname === 'localhost' && loc.origin.startsWith('http:')
      ? loc.origin.replace('//localhost', '//127.0.0.1')
      : loc.origin;
  return `${origin}${loc.pathname}`;
}

/**
 * The address the login will use here, to show and to register: the fixed one of the desktop and Android apps (a loopback
 * listener, a page that opens the app), else the page's own.
 */
export function plannedRedirectUri(): string {
  return (typeof oauthRedirectUri === 'function' ? oauthRedirectUri() : null) ?? redirectUri();
}

/** Why this address cannot be a redirect URI (plain http on a non-loopback host), or '' when it can. */
export function redirectProblem(uri: string): string {
  const url = new URL(uri);
  const loopback = url.hostname === '127.0.0.1' || url.hostname === '[::1]';
  return url.protocol === 'https:' || loopback
    ? ''
    : 'Spotify only accepts https addresses and 127.0.0.1 for the login, so it cannot send you back to this address.';
}

export const savedClientId = (store: Storage = localStorage): string => read(store).clientId ?? '';

/** A Spotify client ID is 32 hex characters. */
export const isClientId = (id: string): boolean => /^[0-9a-f]{32}$/i.test(id.trim());

/**
 * The client ID in use: the user's own when it is valid, else the built-in one. A saved value that is no client ID
 * (typed into an older version of the box, say) is ignored instead of sending Spotify an invalid one.
 */
export const activeClientId = (store: Storage = localStorage): string => {
  const own = savedClientId(store).trim();
  return isClientId(own) ? own : DEFAULT_CLIENT_ID;
};

/** Remembers (or with '' forgets) the user's own client ID; throws when it is not a client ID. */
export function setClientId(id: string, store: Storage = localStorage) {
  if (id.trim() && !isClientId(id))
    throw new Error(
      'That is not a Spotify client ID (32 letters and digits, from your app at developer.spotify.com/dashboard).',
    );
  write(store, { clientId: id.trim() });
}

/** Builds the URL to send the user to, and remembers the verifier for `completeLogin`. */
export async function beginLogin(redirect: string, store: Storage = localStorage): Promise<string> {
  const clientId = activeClientId(store);
  const verifier = randomVerifier();
  const state = randomVerifier(16);
  write(store, { usedClientId: clientId, verifier, state });
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirect,
    code_challenge_method: 'S256',
    code_challenge: await challengeOf(verifier),
    state,
  });
  params.set('scope', neededScopes().join(' '));
  return `${AUTHORIZE}?${params}`;
}

interface TokenAnswer {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
  scope?: string;
}

function keep(store: Storage, t: TokenAnswer) {
  write(store, {
    accessToken: t.access_token,
    // A refresh answer may leave out the refresh token: keep the old one then.
    ...(t.refresh_token ? { refreshToken: t.refresh_token } : {}),
    expiresAt: Date.now() + t.expires_in * 1000,
    ...(t.scope !== undefined ? { scope: t.scope } : {}),
    verifier: undefined,
  });
  notifyAuth();
}

async function tokenRequest(body: Record<string, string>, fetchFn: typeof fetch): Promise<TokenAnswer> {
  const res = await fetchFn(TOKEN, {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams(body),
  });
  if (!res.ok) throw await failure(res);
  return (await res.json()) as TokenAnswer;
}

/** Exchanges the `code` Spotify appended to the redirect URI for tokens. */
export async function completeLogin(
  code: string,
  redirect: string,
  store: Storage = localStorage,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const { usedClientId, verifier } = read(store);
  if (!usedClientId || !verifier) throw new Error('No login in progress.');
  keep(
    store,
    await tokenRequest(
      {
        client_id: usedClientId,
        grant_type: 'authorization_code',
        code,
        redirect_uri: redirect,
        code_verifier: verifier,
      },
      fetchFn,
    ),
  );
}

/**
 * A valid access token, refreshed when it expires within a minute. When the refresh fails the login is dropped (the
 * user has to log in again) and the error says why. Returns null when not signed in.
 */
export async function accessToken(
  store: Storage = localStorage,
  fetchFn: typeof fetch = fetch,
): Promise<string | null> {
  const s = read(store);
  if (s.accessToken && s.expiresAt && s.expiresAt - Date.now() > 60_000) return s.accessToken;
  if (!s.refreshToken || !s.usedClientId) return null;
  try {
    keep(
      store,
      await tokenRequest(
        { client_id: s.usedClientId, grant_type: 'refresh_token', refresh_token: s.refreshToken },
        fetchFn,
      ),
    );
    return read(store).accessToken ?? null;
  } catch (e) {
    spotifyLogout(store);
    throw new Error(`${(e as Error).message} You were logged out.`, { cause: e });
  }
}

/**
 * Finishes a login from what Spotify sent back (`code`, `state` or `error`): checks that it answers the login in
 * progress, then trades the code for tokens. Throws with a readable message.
 */
export async function acceptAnswer(
  params: URLSearchParams,
  redirect: string,
  store: Storage = localStorage,
  fetchFn: typeof fetch = fetch,
): Promise<void> {
  const error = params.get('error');
  if (error)
    throw new Error(
      error === 'access_denied' ? 'The Spotify login was cancelled.' : `Spotify login failed (${error}).`,
    );
  const code = params.get('code');
  if (!code) throw new Error('Spotify sent no login code.');
  const { state } = read(store);
  if (!state || params.get('state') !== state)
    throw new Error('The Spotify login did not match this request. Try again.');
  write(store, { state: undefined });
  await completeLogin(code, redirect, store, fetchFn);
}

/** What went wrong with the last login, kept for the tab to show. */
let loginError = '';
export const lastLoginError = () => loginError;

/**
 * Logs in. In the desktop and Android apps the login page opens in the system browser and the answer comes back to the
 * app (host `beginOAuth`); elsewhere the page itself goes to Spotify and `finishLoginFromUrl` finishes the login when it
 * is opened again. Throws with a readable message (also kept in `lastLoginError`).
 */
export async function startLogin(store: Storage = localStorage): Promise<void> {
  loginError = '';
  try {
    if (!hasConsented(store)) throw new Error('Read and accept the terms and the privacy notice first.');
    const session = typeof beginOAuth === 'function' ? await beginOAuth((uri) => beginLogin(uri, store)) : null;
    if (session) {
      await acceptAnswer(await session.result, session.redirectUri, store);
      return;
    }
    const uri = redirectUri();
    const problem = redirectProblem(uri);
    if (problem) throw new Error(problem);
    location.assign(await beginLogin(uri, store));
  } catch (e) {
    loginError = (e as Error).message;
    notifyAuth();
    throw e;
  }
}

/**
 * Call once at start-up: when the page was opened by Spotify's redirect (`?code=…` or `?error=…`) and a login is in
 * progress, it finishes the login and removes the parameters from the address. Returns whether a login was completed.
 */
export async function finishLoginFromUrl(store: Storage = localStorage): Promise<boolean> {
  const url = new URL(location.href);
  if ((!url.searchParams.has('code') && !url.searchParams.has('error')) || !read(store).verifier) return false;
  const params = new URLSearchParams(url.searchParams);
  for (const k of ['code', 'error', 'state']) url.searchParams.delete(k);
  history.replaceState(null, '', url);
  try {
    await acceptAnswer(params, redirectUri(), store);
    loginError = '';
    return true;
  } catch (e) {
    loginError = (e as Error).message;
    notifyAuth();
    return false;
  }
}

export function spotifyAuth(store: Storage = localStorage): ProviderAuth {
  const { accessToken: a, refreshToken } = read(store);
  return a || refreshToken ? 'signed-in' : 'signed-out';
}

export function spotifyLogout(store: Storage = localStorage) {
  write(store, {
    accessToken: undefined,
    refreshToken: undefined,
    expiresAt: undefined,
    scope: undefined,
    verifier: undefined,
    usedClientId: undefined,
  });
  notifyAuth();
}

/** The scopes Bard needs that the saved login lacks (all of them for a login made before Bard asked for any). */
export function missingScopes(store: Storage = localStorage): string[] {
  const granted = new Set((read(store).scope ?? '').split(/\s+/));
  return neededScopes().filter((s) => !granted.has(s));
}

const API = 'https://api.spotify.com/v1';
/** Rate limit (429 without a reason): at most this many retries, waiting at most this many seconds each time. */
const MAX_RETRIES = 3;
const MAX_WAIT_S = 60;
/** Without a `Retry-After`, a quota error blocks requests for an hour. */
const QUOTA_DEFAULT_S = 3600;

function quotaBlocked(until: number): SpotifyError {
  const at = new Date(until).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
  return new SpotifyError(
    `This feature is temporarily unavailable: the Spotify app has used up its request quota. Try again after ${at}.`,
    429,
    'QUOTA_EXCEEDED',
    Math.ceil((until - Date.now()) / 1000),
  );
}

/**
 * A Web API request with the user's token. A 429 with a short `Retry-After` is retried once; any other failure throws
 * an error with a readable message (`describeSpotifyError`). Answers 204 with `undefined`.
 */
/**
 * The body of a successful answer. The player endpoints (pause, seek, volume, play) answer with an empty body or plain
 * text rather than JSON (and not always with 204), which must not count as a failure: whatever is not JSON is `undefined`.
 */
async function okBody(res: Response): Promise<unknown> {
  if (res.status === 204) return undefined;
  const text = await res.text();
  if (!text.trim()) return undefined;
  try {
    return JSON.parse(text);
  } catch {
    return undefined;
  }
}

export async function spotifyRequest<T>(
  path: string,
  init: { method?: string; body?: unknown } = {},
  store: Storage = localStorage,
  fetchFn: typeof fetch = fetch,
): Promise<T> {
  // After a quota error nothing is sent until the time in `Retry-After` has passed (the endpoint groups are not public).
  const blocked = read(store).quotaUntil ?? 0;
  if (Date.now() < blocked) throw quotaBlocked(blocked);
  for (let attempt = 0; ; attempt++) {
    const token = await accessToken(store, fetchFn);
    if (!token) throw new Error('You are not logged in to Spotify.');
    const res = await fetchFn(`${API}${path}`, {
      method: init.method ?? 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(init.body !== undefined ? { 'Content-Type': 'application/json' } : {}),
      },
      body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
    });
    if (res.ok) return (await okBody(res)) as T;
    const error = await failure(res);
    if (!(error instanceof SpotifyError) || error.status !== 429) throw error;
    if (error.reason === 'QUOTA_EXCEEDED') {
      // Quota: retrying will not help. Block further requests and let the caller show the message.
      write(store, { quotaUntil: Date.now() + (error.retryAfter ?? QUOTA_DEFAULT_S) * 1000 });
      throw error;
    }
    // Rate limit: wait `Retry-After` (1 second when missing), a few times at most; a very long wait counts as failed.
    const wait = error.retryAfter ?? 1;
    if (attempt >= MAX_RETRIES || wait > MAX_WAIT_S) throw error;
    await new Promise((r) => setTimeout(r, wait * 1000));
  }
}

export const spotifyProvider: MusicProvider = {
  id: 'spotify',
  name: 'Spotify',
  auth: () => spotifyAuth(),
  playable: true,
  note: 'Playback in the app needs Spotify Premium.',
};
