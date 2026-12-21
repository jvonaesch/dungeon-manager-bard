---
tags: [concept]
status: experimental
---

# Bard

Code: `src/` (`index.ts`, `contract.ts`, `player/`, `providers/`, `ui/`, `commands.ts`) · Status: experimental, first slice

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

The host's `Extension` type has no UI slots yet, so `src/contract.ts` defines the ones Bard needs as optional extra fields. The core app has to read them (a host API addition, no version bump):

- `toolbarItems: { id, label, icon, onClick }[]`: buttons in the toolbar.
- `views: { id, title, icon?, component }[]`: components the host can open as a tab without a file. The toolbar `onClick` has to open `bard.music` (TODO in `index.ts`, needs a host function such as `openView(id)`).
- `shell: { id, placement: 'bottom', component }[]`: components rendered once in the app shell, below the canvas and sidebar.

Until then an imported Bard loads and does nothing visible.

## Command palette

TODO: another thread is building the Ctrl+P palette and `registerCommand` in the core app. `src/commands.ts` lists the planned commands (open tab, toggle bar, play/pause, next, previous). Wire them up when that API exists; nothing is registered now.

## Develop

`npm install`, then `npm run lint`, `format:check`, `typecheck`, `test`, `build` (writes `dist/bard-<version>.dmext`, imported under Settings > App > Extensions). The code needs no checkout of Dungeon Manager: `react` and `react/jsx-runtime` are provided by the app at run time.

## Not built yet

Host slots (above), Spotify login button and playback, Deezer, YouTube, folder import, saved playlists, persistence of the queue, media session (system media keys), command palette.
