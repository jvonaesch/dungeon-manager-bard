---
tags: [concept]
status: experimental
---

# Bard

Code: `src/` (`index.ts`, `contract.ts`, `player/`, `providers/`, `ui/`, `commands.ts`) · Status: experimental

Bard is an extension for Dungeon Manager that plays music in the app. A **toolbar icon** opens the **Music tab**; from there the user switches on the **playback bar**, which sits at the bottom of the whole window (not inside the tab) and keeps playing while other tabs are used.

## What works

- **Local files**: _Add audio files…_ in the tab queues the picked files (natural sort, blob URLs). Play, pause, previous, next, seek, volume, repeat (off, all, one).
- **Playback bar**: opens when a track starts or with the _Show playback bar_ switch; the × hides it (playback continues).
- **Spotify login**: see [[#Spotify]].

## Providers

`MusicProvider` (`player/types.ts`) is the interface; the tab lists `PROVIDERS` (`providers/index.ts`).

| Provider    | State      | Notes                                           |
| ----------- | ---------- | ----------------------------------------------- |
| Local files | works      | no account                                      |
| Spotify     | login only | playback needs the Web Playback SDK and Premium |

## Spotify

_Log in with Spotify_ in the tab (`ui/SpotifyLogin.tsx`, `providers/spotify.ts`) uses the authorization code flow with **PKCE**: no client secret exists or is needed. Bard ships with the client ID of its Spotify app (`DEFAULT_CLIENT_ID`, a public value); under _Use my own Spotify app_ a user can enter their own, which then needs their app's redirect URI registered.

- **Development mode limit.** Until Spotify grants the app extended quota, only the app owner (who needs Spotify Premium) and up to 5 users added on the app's User Management page can log in; everybody else gets a 403 after signing in. The tab says so and the 403 message names the likely causes (not allowlisted, owner without Premium, missing scope, no Premium for playback). Once extended quota is granted, nothing in Bard has to change: every user can use the built-in client ID.
- **Redirect URI.** The page the app is served from (`redirectUri()`): it must be registered in the Spotify app at developer.spotify.com/dashboard (app settings > Redirect URIs) and be `https://…` or `http://127.0.0.1:PORT/path`. `localhost` is never used (it becomes `127.0.0.1`); any other plain http address, and a desktop build without a web address, cannot log in (the button is disabled with a message). The tab shows the exact URI under _Use my own Spotify app_.
- **Scopes.** None yet: only the login exists and it calls no Web API endpoint (only the token endpoint of accounts.spotify.com). When playback is built, add the scopes it needs (`streaming` for the Web Playback SDK) and use only endpoints of Spotify's Personal-app OpenAPI spec.
- **Tokens** are kept in `localStorage`, refreshed a minute before they expire (`accessToken()`); when the refresh fails the user is logged out with the reason.
- **Errors** (`describeSpotifyError`): 400, 401 (log in again), 403 (above), 429 (`QUOTA_EXCEEDED` stops, otherwise wait the `Retry-After` time; automatic retries are only for the future API calls) and 5xx get a clear message.
- **Terms.** Spotify content is not cached beyond what is needed and is never used to train or feed an AI model. The tab credits Spotify in text; the official logo asset (Spotify's design guidelines) still has to be added.

## Host contract

Dungeon Manager (since the extension UI slots, see its `docs/concepts/Extension UI.md`) reads these optional fields of `Extension`; `src/contract.ts` mirrors them:

- `toolbarItems`: Bard's Music button, with `view: 'bard.music'` so it opens the tab.
- `views`: the Music tab (`BardTab`).
- `shell`: the playback bar, once at the bottom of the whole window.
- `commands`: the palette commands below.

From the host API Bard uses `openExtensionView` (`src/host.d.ts`).

## Command palette

`src/commands.ts`, registered by the host with the extension (ids start with `bard.`) and removed with it: _Bard: Open music tab_, _Toggle playback bar_, _Play / pause_, _Next track_, _Previous track_ (the last three only while something is queued). They show in Ctrl+P.

## Develop

`npm install`, then `npm run lint`, `format:check`, `typecheck`, `test`, `build` (writes `dist/bard-<version>.dmext`, imported under Settings > App > Extensions). The code needs no checkout of Dungeon Manager: `react` and `react/jsx-runtime` are provided by the app at run time.

## Not built yet

Spotify playback, Deezer and YouTube (left out for now: Deezer may no longer register apps, YouTube needs Google sign-in and the IFrame Player API), folder import, saved playlists, persistence of the queue, media session (system media keys).
