import type { MusicProvider, ProviderAuth } from '../player/types';

/**
 * Spotify login: authorization code flow with PKCE, so there is no client secret. Bard ships with the client ID of its
 * Spotify app (`DEFAULT_CLIENT_ID`, a public value); a user can override it with their own app.
 *
 * Until Spotify grants the app extended quota, it is in development mode: only the app owner and up to 5 users added
 * on its User Management page can log in (everybody else gets a 403 after a successful sign-in). `describeSpotifyError`
 * says so. Only the login exists so far: it calls the token endpoint of accounts.spotify.com, no Web API endpoint.
 * Playback needs the Web Playback SDK (Premium) and the scopes it asks for come with it. See DOCS.md#Spotify
 */
export const DEFAULT_CLIENT_ID = '32a0d54868e44981b503aaef2ba9045a';

const AUTHORIZE = 'https://accounts.spotify.com/authorize';
const TOKEN = 'https://accounts.spotify.com/api/token';
/** Only what the app needs: nothing yet (login only). Add `streaming` & co. when playback is built. */
const SCOPES: string[] = [];

const KEY = 'bard.spotify';

interface Stored {
  /** The user's own client ID (override); empty means the built-in one. */
  clientId?: string;
  /** The client ID the login in progress or the tokens belong to (needed to refresh). */
  usedClientId?: string;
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

/** A readable message for a failed Spotify request (token endpoint or Web API). */
export function describeSpotifyError(status: number, body?: unknown, retryAfter?: string | null): string {
  const reason = typeof (body as { reason?: unknown })?.reason === 'string' ? (body as { reason: string }).reason : '';
  const detail =
    (body as { error_description?: unknown })?.error_description ??
    (body as { error?: { message?: unknown } })?.error?.message;
  switch (status) {
    case 400:
      return `Spotify refused the request${typeof detail === 'string' ? `: ${detail}` : ''}. Try logging in again.`;
    case 401:
      return 'The Spotify login expired. Log in again.';
    case 403:
      return (
        'Spotify refused access (403). Likely causes: this Spotify app is still in development mode, where only its owner ' +
        'and up to 5 allowlisted users can log in until Spotify grants extended quota; the app owner has no Spotify ' +
        'Premium; a permission (scope) is missing; or playback was requested without Premium.'
      );
    case 429:
      return reason === 'QUOTA_EXCEEDED'
        ? 'The Spotify app has used up its request quota. Try again later.'
        : `Spotify is rate limiting this app. Try again${retryAfter ? ` in ${retryAfter} seconds` : ' in a moment'}.`;
    default:
      return status >= 500
        ? `Spotify is having trouble (${status}). Try again later.`
        : `Spotify answered ${status}${typeof detail === 'string' ? `: ${detail}` : ''}.`;
  }
}

async function failure(res: Response): Promise<Error> {
  let body: unknown;
  try {
    body = await res.json();
  } catch {
    body = undefined;
  }
  return new Error(describeSpotifyError(res.status, body, res.headers.get('Retry-After')));
}

/**
 * The address Spotify sends the user back to, which must be registered in the Spotify app. Spotify allows https
 * addresses and loopback ones with an IP (`http://127.0.0.1:PORT/path`); `localhost` is refused, so it becomes
 * 127.0.0.1.
 */
export function redirectUri(loc: Pick<Location, 'origin' | 'pathname' | 'hostname'> = location): string {
  const origin = loc.hostname === 'localhost' ? loc.origin.replace('//localhost', '//127.0.0.1') : loc.origin;
  return `${origin}${loc.pathname}`;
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
  write(store, { usedClientId: clientId, verifier });
  const params = new URLSearchParams({
    client_id: clientId,
    response_type: 'code',
    redirect_uri: redirect,
    code_challenge_method: 'S256',
    code_challenge: await challengeOf(verifier),
  });
  if (SCOPES.length) params.set('scope', SCOPES.join(' '));
  return `${AUTHORIZE}?${params}`;
}

interface TokenAnswer {
  access_token: string;
  refresh_token?: string;
  expires_in: number;
}

function keep(store: Storage, t: TokenAnswer) {
  write(store, {
    accessToken: t.access_token,
    // A refresh answer may leave out the refresh token: keep the old one then.
    ...(t.refresh_token ? { refreshToken: t.refresh_token } : {}),
    expiresAt: Date.now() + t.expires_in * 1000,
    verifier: undefined,
  });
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

/** Sends the browser to Spotify's login page (the app reloads on return, see `finishLoginFromUrl`). */
export async function startLogin(store: Storage = localStorage): Promise<void> {
  const uri = redirectUri();
  const problem = redirectProblem(uri);
  if (problem) throw new Error(problem);
  location.assign(await beginLogin(uri, store));
}

/** What the app was told when the user came back from Spotify, kept for the tab to show. */
let loginError = '';
export const lastLoginError = () => loginError;

/**
 * Call once at start-up: when the page was opened by Spotify's redirect (`?code=…` or `?error=…`) and a login is in
 * progress, it finishes the login and removes the parameters from the address. Returns whether a login was completed.
 */
export async function finishLoginFromUrl(store: Storage = localStorage): Promise<boolean> {
  const url = new URL(location.href);
  const code = url.searchParams.get('code');
  const error = url.searchParams.get('error');
  if ((!code && !error) || !read(store).verifier) return false;
  for (const k of ['code', 'error', 'state']) url.searchParams.delete(k);
  history.replaceState(null, '', url);
  if (!code) {
    loginError = error === 'access_denied' ? 'The Spotify login was cancelled.' : `Spotify login failed (${error}).`;
    return false;
  }
  try {
    await completeLogin(code, redirectUri(), store);
    loginError = '';
    return true;
  } catch (e) {
    loginError = (e as Error).message;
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
    verifier: undefined,
    usedClientId: undefined,
  });
}

export const spotifyProvider: MusicProvider = {
  id: 'spotify',
  name: 'Spotify',
  auth: () => spotifyAuth(),
  playable: false,
  note: 'Playback (Web Playback SDK, Premium) is not built yet.',
};
