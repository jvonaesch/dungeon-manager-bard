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
- **Spotify login**: _Log in with Spotify_ in the tab (`ui/SpotifyLogin.tsx`) sends the browser to Spotify (authorization code flow with PKCE, `providers/spotify.ts`, tested) and finishes the login when the app reloads with `?code=`. The user brings their own client ID from developer.spotify.com and registers the app's address (shown in the tab) as redirect URI. Tokens are kept in `localStorage`. No playback yet; a desktop build without a web address may not be able to receive the redirect.

## Providers

`MusicProvider` (`player/types.ts`) is the interface; the tab lists `PROVIDERS` (`providers/index.ts`).

| Provider    | State      | Notes                                           |
| ----------- | ---------- | ----------------------------------------------- |
| Local files | works      | no account                                      |
| Spotify     | login only | playback needs the Web Playback SDK and Premium |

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
