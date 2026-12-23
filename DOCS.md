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
- **Scopes** (`scopesFor` / `neededScopes()` in `providers/spotify.ts`), least privilege per Spotify's scopes page: always `user-library-read` (saved songs and albums), `playlist-read-private` (playlists and their items) and `user-modify-playback-state` (start, pause, seek, volume); in the desktop and Android apps (remote control) also `user-read-playback-state` (devices, player state); in the browser build (Web Playback SDK) also `streaming`. Not requested: `user-read-email` / `user-read-private` (Personal apps never receive that data), `playlist-read-collaborative` (no Web API endpoint requires it), `user-follow-read` (unused). The granted scopes are stored and a login that lacks a needed one asks to log in again (`missingScopes`).
- **Playback has two modes** (`backendFor` in `player/playerStore.ts`, chosen by `sdkPlayerAvailable()` in `player/spotifyMode.ts`: the SDK only on the web build in a desktop browser; a mobile browser, where Spotify does not support the SDK, controls a device like the apps):
  - **Remote control (default; desktop and Android apps).** `player/spotifyRemote.ts` controls one of the user's Spotify devices (the Spotify app on a phone or computer, a speaker) through the Web API: no sound is made in Bard, so it needs no DRM. Needs **Premium**. A track starts with `PUT /me/player/play` (with `device_id` when a device is chosen in the settings, otherwise the active device); `PUT /me/player/pause`, `/seek?position_ms=`, `/volume?volume_percent=` (a refusal is ignored: some devices have no remote volume; the first volume the player sets on creation is not sent, so Bard does not change the device's volume by itself). The position is read every 2 seconds with `GET /me/player`; another song, nothing playing, or a stop at the start/end of the track counts as ended (the API has no "ended"). The settings list the devices (`ui/DevicePicker.tsx`, `GET /me/player/devices`, restricted devices left out) and remember the choice in `localStorage` (`bard.spotify.device`). Errors: 404 `NO_ACTIVE_DEVICE` says to open Spotify on a device (and pick it in the settings), 403 `PREMIUM_REQUIRED` says Premium is needed.
  - **Web Playback SDK (desktop browsers only).** `player/spotifyBackend.ts`: the SDK registers Bard as a Spotify Connect device; a track is started with `PUT /me/player/play?device_id=…` and then controlled through the SDK. Each track is played alone (the player store keeps the queue and repeat); the SDK has no "ended" event, so a track that is paused at 0 with itself in `previous_tracks` counts as ended, and the position is polled once a second. Needs Premium and DRM (Widevine): browsers have it, stock Electron and Android WebViews do not (Spotify does not support the SDK there).
  - The desktop and Android apps are recognised by `dungeonManagerDesktop` (desktop preload) and Capacitor's `isNativePlatform()`. Scopes added for this: `user-read-playback-state`, `user-modify-playback-state`; a login made before has to be repeated (`missingScopes`).
  - **Endpoints.** Checked by name against the endpoint lists of Spotify's scopes page (Get Available Devices, Get Playback State, Pause Playback, Seek To Position, Set Playback Volume, Start/Resume Playback, Transfer Playback, all under `user-modify-playback-state` / `user-read-playback-state`). The exact paths and parameters (`/me/player`, `/me/player/devices`, `/me/player/pause`, `/seek?position_ms=`, `/volume?volume_percent=`) are still from memory of the Web API reference, whose pages are not reachable from the build environment: compare them there when the spec changes.
- **Web API** (`spotifyRequest`): token from `accessToken()`. Successful answers without JSON (the player endpoints answer pause, seek and volume with an empty or plain-text body) count as success with no data, not as an error. Errors become a `SpotifyError` (`status`, `reason`, `retryAfter`); the `reason` is read from `error.reason` of the body, where Spotify puts it. **Rate limit** (429 without a reason): wait `Retry-After` (1 second when missing), at most 3 retries, a wait over 60 seconds counts as failed. **Quota** (`reason: QUOTA_EXCEEDED`): never retried; the time of `Retry-After` (an hour when missing) is saved (`quotaUntil` in `bard.spotify`) and **no request** is sent before it, whatever the endpoint (the groups are not public); the message says "This feature is temporarily unavailable". To keep the volume low the remote-control player asks Spotify for the state every 5 seconds only (the position in between is counted locally, plus one request when the song should be over), and seek and volume are sent once the slider rests (300 ms); a quota error, 401 or 403 stops that polling. Endpoints: `/me/tracks`, `/me/playlists`, `/playlists/{id}/items` (reads `item` or `track` and `items` or `tracks`, since Spotify is renaming them), `/me/player/play` and the player endpoints above. Check them against Spotify's Personal-app OpenAPI spec when it changes.
- **Own client ID.** The _Use my own Spotify client ID_ box of the login (`ui/SpotifyLogin.tsx`; `setClientId` / `activeClientId` in `providers/spotify.ts`) lets anyone log in with their own Spotify app until Bard has an approved client: it lists the steps (create the app, register the redirect URI the login would use right now, tick _Web API_, copy the _Client ID_ here, add other users under _User management_) and says never to enter a client secret (PKCE needs none). An empty box means the built-in `DEFAULT_CLIENT_ID`; a value that is not 32 hex characters is rejected with an error and never sent. The ID is saved when _Log in_ is pressed and the login remembers the one it used (`usedClientId`), so the token exchange and refresh match it.
- **Desktop and Android.** The login works through the system browser (above), playback by remote control (above). Not tried on real devices when written.
- **Tokens** are kept in `localStorage`, refreshed a minute before they expire (`accessToken()`); when the refresh fails the user is logged out with the reason.
- **Errors** (`describeSpotifyError`): 400, 401 (log in again), 403 (above; `PREMIUM_REQUIRED` says playback control needs Premium), 404 (`NO_ACTIVE_DEVICE` says to open Spotify on a device), 429 (above) and 5xx get a clear message.
- **Terms** (Spotify's Developer Terms, Design guidelines):
  - **Consent.** Before the first login the user reads and accepts Bard's terms of use (the minimum terms of section V.11) and privacy notice (V.12) (`ui/Legal.tsx`, `providers/consent.ts`, remembered as `bard.consent`; `startLogin` refuses without it; raise `CONSENT_VERSION` after changing the text so users accept again). The terms say outright that the developer takes no responsibility for damage caused by the software. The wording is a draft: have it checked before Bard is passed on widely. Contact is the repository's issue page.
  - **Public pages.** The same terms and privacy text is published with GitHub Pages from `docs/` (`index.md`, `terms.md`, `privacy.md`, `_config.yml`; settings: _Pages > Deploy from a branch > `main` > `/docs`_), at `https://jvonaesch.github.io/dungeon-manager-bard/terms/` and `/privacy/`, and linked from the in-app notice (`ui/Legal.tsx`). Change both together (a test checks the key statements); the contact is the repository's issue page.
  - **Disconnect and deletion.** _Log out_ (`providers/disconnect.ts`) deletes everything that came from the account at once (limit: five days): the tokens, the playback device, the pins, which playlist is in which folder (the folders themselves are the user's own and stay), and the Spotify songs in the queue. It also points to spotify.com/account/apps to remove Bard's access. Bard has no server.
  - **Storing content.** Metadata and cover art are only held in memory while shown; nothing of the library is saved, only ids (pins, folders). Spotify content is never used to train or feed an AI model, and Bard is not developed with it fed into AI tools.
  - **Branding.** Logo, attribution, artwork and the link to Spotify: see `ui/SpotifyLink.tsx` and the design guidelines.
  - **Personal use.** Spotify's terms allow an app in development mode for private personal use only; Bard is not distributed as a public service until extended quota is granted.

## Host contract

Dungeon Manager (since the extension UI slots, see its `docs/concepts/Extension UI.md`) reads these optional fields of `Extension`; `src/contract.ts` mirrors them:

- `toolbarItems`: Bard's Music button, with `view: 'bard.music'` so it opens the tab.
- `views`: the Music tab (`BardTab`) and the Spotify library (`LibraryView`).
- `shell`: the playback bar, once at the bottom of the whole window.
- `commands`: the palette commands below.

From the host API Bard uses `openExtensionView` and `openMenu` (`src/host.d.ts`). `openMenu` (the app's popup menu) is newer than the first host API: when the app lacks it, `ui/contextMenu.ts` does nothing and the browser's own menu stays.

## Right-click menus, pins, folders, search

- A right click on a song (in a playlist, album or the liked songs: _Play_, _Play next_ and _Add to queue_), on a queued song or on a library panel opens the app's own menu (`showContextMenu`): _Play now_ and _Remove from queue_ in the queue; _Open_, _Play_, _Play next_, _Add to queue_ and _Pin to top_ / _Unpin_ on a panel. _Play after current song_ (`player.continueWith`) swaps only the rest of the list (Next up) for the playlist or album: the song that plays keeps playing and the songs added with _Add to queue_ stay in front (shuffled when shuffle is on). _Play next_ puts the songs at the top of the queue (`enqueue(tracks, true)`: right after the current song, before songs queued earlier); _Add to queue_ puts them after those.
- **Pins** (`providers/pins.ts`, `localStorage` `bard.pins`) are local, not related to the Spotify account. Pinned panels come first, in the order pinned, with a separator after them. In the list view the pin badge sits at the right end of the row, and a title that does not fit scrolls sideways.
- **Folders** (`providers/folders.ts`, `bard.folders`) group playlists inside Bard only: Spotify's Web API does not expose the folders of its own apps. _New folder_ is hidden for now (`SHOW_NEW_FOLDER` in `ui/Library.tsx`); an opened folder is its own little library with the tab's back button to leave it.
- The search field filters the loaded panels by name; the selector next to it (All, Playlists, Albums, Artists) is the app's own segmented control (`ui/Segmented.tsx`).
- The queue page has **Your queue** (songs added with _Add to queue_; they play right after the current song, `queued: true` on the track) and **Next up** (the rest of the playlist or album). Songs are dragged inside a list or from one to the other (`player.moveTo`): into Next up a song takes its place among the songs coming from the list, into Your queue it plays before them. A queued song stops being queued when it starts.

## The play button and the position slider

The play buttons of the bar and of a playlist page (`.bard-bar__play`) are coloured like the app's Roll button (`.phone-bar__roll`) on every screen: the mana gradient inside a soft mana ring (`--hex-edge`, `--hex-fill`, `--bard-hex-border`), the same glow and the icon's shadow; the hexagon shape and the hover, press and focus behaviour are unchanged. On the phone it is bigger (54 px, 4 px ring) than elsewhere (42 px, 3 px ring). The position slider in the bar matches: the played part is the same gradient (its width is the CSS variable `--seek`, set inline by `PlaybackBar`), the thumb a small gradient disc in a soft ring. The volume slider keeps the browser's own look.

## Playing a playlist after the current song

The setting _Play after the current song_ (Settings tab, a switch using the app's `switch` class; `playAfterCurrent` in `bard.settings` next to `barEnabled`) makes the play buttons of playlist and album panels and of a playlist page continue after the current song (`player.playList` → `continueWith`) instead of replacing what plays. Their icon then has a line under the triangle (`bard.play-continue`). The right-click menu of a panel always offers both _Play_ and _Play after current song_.

## The now-playing page

Pressing the playback bar (anywhere that is not one of its buttons or sliders, or with Enter or Space on its track) opens the Music tab on the `playing` route (`ui/PlayingView.tsx`, pushed on the history like a playlist, so Back leaves it). It shows the current cover, the title and artist (or the error), the position slider, and every control of the bar: shuffle, previous, play / pause, next, repeat, stop, volume and a button to the queue. A Spotify song gets the artwork's colour behind it and the Spotify link, like the bar. Nothing playing shows a short note.

Shuffle is **on by default** and remembered (setting `shuffle` next to `barEnabled` and `playAfterCurrent` in `bard.settings`; `player.setShuffle` saves it): playing a playlist or album starts at the chosen song (a random one with the play button) and plays the rest in random order; switching it off puts the songs still to come back in list order.

On a phone (below 700 px) the bar is hidden while this page shows, because the page has every control; it is back on any other page. Wider windows keep it.

## Music that already plays on the device

Where Spotify is remote controlled (desktop and Android apps, mobile browsers), Bard asks Spotify once what the device plays (`GET /me/player`, `remoteNow` in `player/spotifyRemote.ts`) when it starts, when the Spotify login finishes and, for a song that is playing, when the app comes back to the front (at most every 30 s; `player/adoptRemote.ts`). A song found there becomes the current song of an empty player (`player.adopt` → backend `attach`): the bar and the now-playing page show it with its position, and the buttons control it, before anything is started in Bard. Spotify's own queue (`GET /me/player/queue`, the songs it plays next) becomes "Next up" in the same step, and the device keeps playing it itself (the backend follows it like a run). The same happens later when the song that plays here is the one Spotify plays and nothing is to come in Bard (music started in another app, or a list that ran out), at most every 30 s while it plays. Spotify's queue does not tell what the user queued, so all of it shows as Next up. A paused song is only picked up at start; nothing is adopted when something is loaded already, when another device than the chosen one plays, or when Spotify does not answer. The browser build plays inside Bard and does not do this.

## Spotify plays its own sequence

With remote control, the songs of the queue that follow the current one and are Spotify songs are handed to the Spotify device as one run (`loadRun`: `PUT /me/player/play` with all their URIs), so Spotify plays them in order itself, also while the phone sleeps or Bard is in the background. Bard follows along (the backend sees the device move to the next URI and reports `advanced`). A local file ends the run: when Spotify has played the last song before it, Bard takes over and plays the file, then hands the following Spotify songs to Spotify again. When the songs to come change (add to queue, play next, drag, remove, shuffle), the new run is not sent at once (that would restart the song): `reloadRun` keeps it waiting (`nextRun`) and the backend sends it about 1.2 s before the song ends (`flushRun`), so the change happens between songs. If the device moves on by itself before that, the waiting run is sent then; if nothing is left to follow, Bard ends or repeats instead. A paused song, or one with under 3 s left, gets it at once (on resume, from where it stopped). Repeating one song plays song by song, so Bard controls the repeat. The in-browser Spotify player (SDK) is unchanged.

## Spotify is not open

Spotify's API cannot start the app, and Bard cannot play Spotify itself in the desktop and Android apps (that needs the browser's DRM, which Spotify only supports in desktop browsers). So when a play command fails because no Spotify device is active (404), Bard opens the Spotify app (`openSpotify`, the `spotify:` link), looks every 1.5 s for up to 20 s until Spotify shows up as a device (the chosen one, else the active one, else the first), and sends the command to it with `device_id`. If none appears, the original error shows. When a run is sent again after the queue changed, the position is set once more about a second later, because some devices start the song over.

## Not skipping songs by mistake

The remote backend decides from `GET /me/player` (every 5 s) that a song is over. To avoid skips that nobody asked for: a song the device plays under another URI than the one sent (Spotify relinks songs for the user's market; `item.linked_from.uri` names the original) still counts as the same song; for 6 s after a play command the state of the song that played before (or a stopped start) is ignored, because the device is still switching, while any other song counts at once (a skip in the Spotify app, a very short song that is over); a device that still shows a song from before the last commands (several quick skips back in a row) is switching, not moving on by itself to that song (`recent`); every song of a run just sent counts as "switching" for those 6 s (`recent`); and the end must be reported by two polls in a row (the second comes 1.5 s after the first).

## When the device goes on without Bard

If Bard was in the background (or the song was changed in the Spotify app) the device may be on another song than Bard thinks. A song later in the run is followed (`advanced`). A song that is not in the run while the run is still going is not Bard's to fight: the backend reports `external`, and the player follows it when it is a song of the queue (`attach` again, with the songs after it), otherwise it lets go (`release`, no pause: the bar goes away, the music goes on, and Bard shows it again the next time it looks, see above). Only the end of the last song of a run is Bard's to decide (the next song is a local file, or the list is over). A changed run that waited for the end of the song (`nextRun`) is sent from the song the device is on, with its position, instead of going back to the song after the old one.

## Swiping songs

On a touch screen a song of a playlist or album can be swiped: to the right (past 64 px) it is added to the queue, to the left it is played next (`onSwipeRight` / `onSwipeLeft` of `TrackRow`, `useSwipe`). The row follows the finger as one gray unit (`.bard-row__slide--swiping`, as wide as the tab: it bleeds into the tab's padding by `--swipe-bleed`, so the gradient shows from the screen border) and shows the matching icon; the first 8 px (`SWIPE_SLOP`) only decide between swiping and scrolling, so the swipe starts at zero without a jump; the first movement decides between a swipe and scrolling (`touch-action: pan-y`).

The area the swiped row (or card) uncovers at its side is the mana gradient of the play button (`ui/SwipeReveal.tsx`, `.bard-swipe`, as wide as the swipe), with the icon in the on-mana colour. The icon grows in from its side while the finger moves (`useSwipe` in `ui/useSwipe.ts` gives `progress`, 0 to 1 over the 64 px that count; CSS `--swipe`). The now-playing card swipes as a whole (not its sliders), following the finger across the whole screen (`useSwipe`'s `max`; the section does not clip, the tab does): left pushes the card away and skips to the next song (`player.next`), whose whole card (`Card` in `ui/PlayingView.tsx`, drawn like the live one: cover, title, its own artwork colour, the slider at the start of that song, the controls as they are) shows from under it in the same grid cell; right pulls the song before (`player.previousTrack`, whatever the position) back over the card from the left. Let go past 64 px, the slide finishes first (the card is sent off, or the pulled card lands: `leave` state in `PlayingView`, taking the app's `--duration`) and only then does the song change; the new song's card is a new element, so it appears where it is. Both cards are laid out identically, so at the end of the swipe nothing jumps. Where there is no neighbouring song the card slides a little and an icon grows in instead.

## Several tabs

Ctrl+Shift on the toolbar button opens one more Music tab (the app opens it to the right of the first). All tabs run in the same page, so the player, the queue and the Spotify session are shared. The first open tab uses the shared navigation (`nav` in `ui/nav.ts`, which the playback bar's queue button drives); every other tab has a navigation of its own (`claimNav`), and when the first closes the next one takes the shared one over. A song dragged from a playlist or album (`player/dragSong.ts`, a variable, since the tabs share the page) can be dropped into _Your queue_ or _Next up_ of the Queue page, also in another tab (`player.insert`). On the phone there is only one tab.

## Narrow tabs

In a tab narrower than 600 px (container query `bard`) the song rows drop the album column.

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

## Narrow places

- **Playback bar** (`ui/PlaybackBar.tsx`, the width of its content is measured with `ui/useWidth.ts`). On phones the grid is track | controls | side with equal outer columns, so the (larger, 54 px) play button sits in the middle of the bar and the Spotify logo is right-aligned and the queue button is hidden (`.bard-bar__queue`; the Queue tab of the Music tab stays). As the bar narrows it gives things up: below 500 px the Spotify logo becomes its round icon (`SpotifyLink icon`), below 420 px the cover goes, below 345 px the queue button goes (a narrow bar on a wider screen). The strip the host puts around the bar is painted like the bar (`--bard-shell-bg`, set while the bar shows) so the bar reaches the bottom edge even where the host adds space under it; the empty band seen on an Android phone came from the host's own padding on that strip (`env(safe-area-inset-bottom)`), see Dungeon Manager's _Extension UI_ page.
- **Tab header** (`.bard-title`): when "Bard" and the Spotify logo do not fit side by side (under 11 rem), only the logo shows.
