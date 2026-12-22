---
tags: [concept]
status: experimental
---

# Bard

Code: `src/` (`index.ts`, `contract.ts`, `player/`, `providers/`, `ui/`, `commands.ts`) · Status: experimental

Bard is an extension for Dungeon Manager that plays music in the app. A **toolbar icon** opens the **Music tab**; the user's Spotify library has its own tab (**Spotify library**, `ui/LibraryView.tsx`). The **playback bar** sits at the bottom of the whole window (not inside any tab) and keeps playing while other tabs are used.

## What works

- **Local files**: _Add audio files…_ in the tab queues the picked files (natural sort, blob URLs). Play, pause, previous, next, seek, volume, repeat (off, all, one).
- **Playback bar**: shown while a track is loaded (playing or paused), gone when nothing is (end of the queue, or the stop button). The setting _Show the playback bar_ in the Music tab (and the palette command) switches it off for good; it is remembered in `localStorage` (`bard.settings`). The host has no settings slot for extensions yet, so the setting lives in the tab.
- **Spotify library**: liked songs and playlists (`providers/spotifyLibrary.ts`), 50 tracks per page with _Load more_; a click plays the loaded list from that track. Spotify's local files, podcast episodes and unplayable tracks are left out.
- **Spotify login**: see [[#Spotify]].

## Providers

`MusicProvider` (`player/types.ts`) is the interface; the player keeps one `AudioBackend` per provider (`backendFor`) and pauses the other when the provider changes; the tab lists `PROVIDERS` (`providers/index.ts`).

| Provider    | State | Notes                                                                                      |
| ----------- | ----- | ------------------------------------------------------------------------------------------ |
| Local files | works | no account                                                                                 |
| Spotify     | works | library view; playback controls a Spotify device (SDK in the browser build), needs Premium |

## Spotify

_Log in with Spotify_ in the tab (`ui/SpotifyLogin.tsx`, `providers/spotify.ts`) uses the authorization code flow with **PKCE**: no client secret exists or is needed. Bard ships with the client ID of its Spotify app (`DEFAULT_CLIENT_ID`, a public value); under _Use my own Spotify app_ a user can enter their own, which then needs their app's redirect URI registered.

- **Development mode limit.** Until Spotify grants the app extended quota, only the app owner (who needs Spotify Premium) and up to 5 users added on the app's User Management page can log in; everybody else gets a 403 after signing in. The tab says so and the 403 message names the likely causes (not allowlisted, owner without Premium, missing scope, no Premium for playback). Once extended quota is granted, nothing in Bard has to change: every user can use the built-in client ID.
- **Redirect URIs.** Every address a login can come back to must be registered in the Spotify app (developer.spotify.com/dashboard > the app > Settings > Redirect URIs); Spotify takes only `https://…` and `http://127.0.0.1:PORT/path` (never `localhost`, no custom schemes). Which one is used depends on where the app runs (host API `beginOAuth`, see Dungeon Manager's _OAuth Login_ page): **desktop app** `http://127.0.0.1:43189/callback` (system browser + loopback listener), **Android app** `https://jvonaesch.github.io/DungeonManager/oauth-callback.html` (system browser, a page of the web app hands the answer to the app's deep link), **web** the page's own address, `https://jvonaesch.github.io/DungeonManager/` (and `/latest/`), or `http://127.0.0.1:5173/` while developing. The login sends a `state` and checks it on return. An older host without `beginOAuth` falls back to the web way (so the desktop and Android apps then show that the address cannot be used).
- **Scopes** (`SCOPES`): `streaming`, `user-read-email`, `user-read-private` (Web Playback SDK) and `user-library-read`, `playlist-read-private`, `playlist-read-collaborative` (library). The granted scopes are stored; a login that lacks one (`missingScopes()`, e.g. made before the library existed) is asked to log in again.
- **Playback has two modes** (`backendFor` in `player/playerStore.ts`, chosen by `sdkPlayerAvailable()` in `player/spotifyMode.ts`):
  - **Remote control (default; desktop and Android apps).** `player/spotifyRemote.ts` controls one of the user's Spotify devices (the Spotify app on a phone or computer, a speaker) through the Web API: no sound is made in Bard, so it needs no DRM. Needs **Premium**. A track starts with `PUT /me/player/play` (with `device_id` when a device is chosen in the settings, otherwise the active device); `PUT /me/player/pause`, `/seek?position_ms=`, `/volume?volume_percent=` (a refusal is ignored: some devices have no remote volume; the first volume the player sets on creation is not sent, so Bard does not change the device's volume by itself). The position is read every 2 seconds with `GET /me/player`; another song, nothing playing, or a stop at the start/end of the track counts as ended (the API has no "ended"). The settings list the devices (`ui/DevicePicker.tsx`, `GET /me/player/devices`, restricted devices left out) and remember the choice in `localStorage` (`bard.spotify.device`). Errors: 404 `NO_ACTIVE_DEVICE` says to open Spotify on a device (and pick it in the settings), 403 `PREMIUM_REQUIRED` says Premium is needed.
  - **Web Playback SDK (browser build only).** `player/spotifyBackend.ts`: the SDK registers Bard as a Spotify Connect device; a track is started with `PUT /me/player/play?device_id=…` and then controlled through the SDK. Each track is played alone (the player store keeps the queue and repeat); the SDK has no "ended" event, so a track that is paused at 0 with itself in `previous_tracks` counts as ended, and the position is polled once a second. Needs Premium and DRM (Widevine): browsers have it, stock Electron and Android WebViews do not (Spotify does not support the SDK there).
  - The desktop and Android apps are recognised by `dungeonManagerDesktop` (desktop preload) and Capacitor's `isNativePlatform()`. Scopes added for this: `user-read-playback-state`, `user-modify-playback-state`; a login made before has to be repeated (`missingScopes`).
  - **Unverified endpoints.** Spotify's developer site is not reachable from the build environment, so the player endpoints above (`/me/player`, `/me/player/devices`, `/me/player/pause`, `/seek`, `/volume`) were written from memory of the Web API and are **not** checked against the Personal-app OpenAPI spec; check them there and drop any that are missing.
- **Web API** (`spotifyRequest`): token from `accessToken()`, one retry of a 429 with a short `Retry-After` (never for `QUOTA_EXCEEDED`). Endpoints: `/me/tracks`, `/me/playlists`, `/playlists/{id}/items` (reads `item` or `track` and `items` or `tracks`, since Spotify is renaming them), `/me/player/play` and the player endpoints above. Check them against Spotify's Personal-app OpenAPI spec when it changes.
- **Own client ID.** The _Use my own Spotify app_ box is hidden for now (`SHOW_OWN_APP` in `ui/SpotifyLogin.tsx`); the code behind it stays and a saved own ID is cleared at the next login.
- **Desktop and Android.** The login works through the system browser (above), playback by remote control (above). Not tried on real devices when written.
- **Tokens** are kept in `localStorage`, refreshed a minute before they expire (`accessToken()`); when the refresh fails the user is logged out with the reason.
- **Errors** (`describeSpotifyError`): 400, 401 (log in again), 403 (above), 429 (`QUOTA_EXCEEDED` stops, otherwise wait the `Retry-After` time; automatic retries are only for the future API calls) and 5xx get a clear message.
- **Terms.** Spotify content is not cached beyond what is needed and is never used to train or feed an AI model. The tab credits Spotify in text; the official logo asset (Spotify's design guidelines) still has to be added.

## Host contract

Dungeon Manager (since the extension UI slots, see its `docs/concepts/Extension UI.md`) reads these optional fields of `Extension`; `src/contract.ts` mirrors them:

- `toolbarItems`: Bard's Music button, with `view: 'bard.music'` so it opens the tab.
- `views`: the Music tab (`BardTab`) and the Spotify library (`LibraryView`).
- `shell`: the playback bar, once at the bottom of the whole window.
- `commands`: the palette commands below.

From the host API Bard uses `openExtensionView` and `openMenu` (`src/host.d.ts`). `openMenu` (the app's popup menu) is newer than the first host API: when the app lacks it, `ui/contextMenu.ts` does nothing and the browser's own menu stays.

## Right-click menus, pins, folders, search

- A right click on a queued song or on a library panel opens the app's own menu (`showContextMenu`): _Play now_ and _Remove from queue_ in the queue; _Open_, _Play_ and _Pin to top_ / _Unpin_ on a panel.
- **Pins** (`providers/pins.ts`, `localStorage` `bard.pins`) are local, not related to the Spotify account. Pinned panels come first, in the order pinned, with a separator after them. In the list view the pin badge sits at the right end of the row, and a title that does not fit scrolls sideways.
- **Folders** (`providers/folders.ts`, `bard.folders`) group playlists inside Bard only: Spotify's Web API does not expose the folders of its own apps. _New folder_ is hidden for now (`SHOW_NEW_FOLDER` in `ui/Library.tsx`); an opened folder is its own little library with the tab's back button to leave it.
- The search field filters the loaded panels by name; the selector next to it (All, Playlists, Albums, Artists) is the app's own segmented control (`ui/Segmented.tsx`).
- The queue page has **Your queue** (songs added with _Add to queue_; they play right after the current song, `queued: true` on the track) and **Next up** (the rest of the playlist or album). Songs are dragged inside a list or from one to the other (`player.moveTo`): into Next up a song takes its place among the songs coming from the list, into Your queue it plays before them. A queued song stops being queued when it starts.

## Command palette

`src/commands.ts`, registered by the host with the extension (ids start with `bard.`) and removed with it: _Bard: Open music tab_, _Toggle playback bar_, _Play / pause_, _Next track_, _Previous track_ (the last three only while something is loaded). They show in Ctrl+P.

## Run locally

`npm run dev:host` runs Dungeon Manager from a GitHub branch (default `main`) with this checkout's Bard in it, uncommitted changes included: `scripts/run-local.mjs` clones the branch into `.dm-host/` (fetched again on every run; `npm ci` only when its lock file changed), builds Bard (`vite build --watch` keeps it current) and starts the app's Vite dev server with a small plugin on top of the app's own config. The plugin serves the current package at `/__bard.dmext`, installs it into the app on every page load (through the app's own `installPackage`) and reloads the page when the build changes. Options: `--branch`, `--repo` (default `git@github.com:jvonaesch/DungeonManager.git`; or `DM_REPO`/`DM_BRANCH`), `--port` (5173), `--open`, `--reinstall`, and `--dm-dir <path>` for a checkout you already have (used as it is: nothing is fetched or reinstalled in it, except `npm install` when it has no `node_modules`). The app is served at `http://127.0.0.1:<port>/`, the address Spotify's login returns to, so register it as a redirect URI. In the terminal, `r` rebuilds Bard on demand and reloads the page, `q` quits and `h` lists the keys. A branch without the host's `openMenu` export (see below) shows no right-click menus.

## Releasing

`.github/workflows/release.yml` follows the pattern of Dungeon Manager's Release workflow. Run it by hand (Actions > Release > Run workflow) with a new tag such as `v0.2.0`, or push a version tag (`git tag v0.2.0 && git push origin v0.2.0`). It first runs the CI workflow (format, lint, type check, tests, build; `ci.yml` is also callable) with the tag's version, so the package that is published is the one that passed, then creates the tag on the built commit and publishes the release with `bard-<version>.dmext`. A tag with a `-` (`v0.2.0-beta.1`), or the _prerelease_ input, makes it a pre-release. The release text comes from `.github/release-notes/<tag>.md` when it exists, else from `release-notes.md` (below its `## Notes` line; clear it after each release and set its base tag), else GitHub generates it; a line on how to import the package is added. Dungeon Manager's Settings > Extensions can download first-party extensions from these releases once Bard is in its `FIRST_PARTY` list (`src/extensions/external/firstParty.ts` there).

## Releases

A release always carries the plain `bard-<version>.dmext` file (Release workflow, `.github/workflows/release.yml`), which Settings > Extensions downloads. CI also keeps the package of every run: as `bard-dmext` (a zip, read by the Release workflow) and as the unzipped `bard-<version>.dmext` itself, so a build can be imported without unpacking anything. GitHub's own _Source code (zip)_ links on a release page are not the extension.

## Develop

`npm install`, then `npm run lint`, `format:check`, `typecheck`, `test`, `build` (writes `dist/bard-<version>.dmext`, imported under Settings > App > Extensions). The code needs no checkout of Dungeon Manager: `react` and `react/jsx-runtime` are provided by the app at run time.

## Not built yet

Spotify login and playback in the desktop app, queue and shuffle controls for Spotify, Deezer and YouTube (left out for now: Deezer may no longer register apps, YouTube needs Google sign-in and the IFrame Player API), folder import, saved playlists, persistence of the queue, media session (system media keys).
