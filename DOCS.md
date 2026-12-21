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
- **Spotify login**: authorization code flow with PKCE (`providers/spotify.ts`, tested). The user brings their own client ID from developer.spotify.com. Tokens are kept in `localStorage`. There is no login button yet and no playback.

## Providers

`MusicProvider` (`player/types.ts`) is the interface; the tab lists `PROVIDERS` (`providers/index.ts`).

| Provider    | State            | Notes                                                                                                                                                                                          |
| ----------- | ---------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Local files | works            | no account                                                                                                                                                                                     |
| Spotify     | login logic only | playback needs the Web Playback SDK and Premium                                                                                                                                                |
| Deezer      | stub             | public API gives 30 s previews; new app registrations may no longer be possible                                                                                                                |
| YouTube     | stub             | Google OAuth for search and playlists, IFrame Player API for playback (the player must stay visible, so the bar needs a small video view); YouTube Music or Premium has no separate public API |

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

Spotify login button and playback, Deezer, YouTube, folder import, saved playlists, persistence of the queue, media session (system media keys).
