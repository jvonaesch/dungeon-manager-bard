# Bard for Dungeon Manager

> **AI disclaimer**: Large parts of this project, including most of its code, tests and documentation, were written
> with AI (Claude, through Claude Code). It is experimental. It has been reviewed and tried out only in part, so
> expect bugs, and check anything that matters to you yourself.

Bard is an experimental extension for [Dungeon Manager](https://github.com/jvonaesch/DungeonManager) that plays
music at the table, from your Spotify library or from local audio files. It adds a **Music tab** (opened from a toolbar
icon or the command palette) and an optional **playback bar** across the bottom of the whole window, so the music
keeps playing while you use other tabs.

## Features

- **Spotify library**: after logging in, the tab opens straight on your library: playlists, saved albums and Liked
  Songs, as big tiles, small tiles or a list, with a search field and an All / Playlists / Albums
  selector. Spotify's local files and podcast episodes are left out.
- **Playlist, album and artist pages**: the cover and a play / pause button, then the songs (album tracks are
  numbered). Clicking a cover enlarges it. In a narrow tab (a phone) the cover becomes a large, centred square (at most 40 % of
  the screen high) with the name and play button below it.
- **Queue**: _Your queue_ (songs added with _Add to queue_, played right after the current song) and _Next up_ (the
  rest of the playlist or album). Songs can be dragged within a list or from one to the other.
- **Pins and folders**: right-click a tile to pin it to the top (kept in Bard only, not in your Spotify account).
  Bard-local playlist folders exist but are hidden for now.
- **Right-click menus** use Dungeon Manager's own menu: open, play, add to queue, pin, remove from queue.
- **Playback bar**: previous, play / pause, next, stop, repeat (off, all, one), position, volume and a button to the
  queue. It shows while something is loaded and can be switched off under the tab's _Settings_.
- **Local files**: add audio files from the queue page to play them without any account.
- **Command palette** (Ctrl+P): open the music tab, show the queue, toggle the playback bar, play / pause, next,
  previous.
- Looks like the app: it uses Dungeon Manager's colours, buttons, menus and icons, and follows its themes.

## Spotify

Log in with the button in the tab (login uses PKCE, so there is no client secret). Playing songs needs **Spotify
Premium**. Two ways of playing:

- **In a browser**, Bard registers itself as a Spotify device and plays in the page (Spotify's Web Playback SDK).
- **In the desktop and Android apps**, Bard controls one of your Spotify devices (the Spotify app on a phone or
  computer, a speaker) and makes no sound itself. Pick the device under _Settings_.

Until Spotify approves the app for everyone, only the app owner and people added to its allowlist can log in; other
accounts get an error after signing in. Which addresses a login can return to, the scopes, and the limits are in
[DOCS.md](DOCS.md#spotify). Spotify content is only used to play it in the app and never to train or feed an AI model.

## Install

Download `bard-<version>.dmext` from the [Releases](https://github.com/jvonaesch/dungeon-manager-bard/releases) page
and import it in Dungeon Manager under Settings > App > Extensions (or let Settings > Extensions download it, as a
first-party extension). It needs a Dungeon Manager version with the extension UI slots and the command palette; the
right-click menus need a version that exports `openMenu`.

## Develop

```sh
npm install
npm run lint && npm run format:check && npm run typecheck && npm test && npm run build
```

`npm run build` writes `dist/bard-<version>.dmext`.

**Try it in the real app**: `npm run dev:host` runs Dungeon Manager from a GitHub branch (default `main`) with this
checkout's Bard installed, at `http://127.0.0.1:5173/` (the address Spotify's login returns to). It rebuilds when files
change; press `r` in the terminal to rebuild now, `q` to quit. Options (`--branch`, `--repo`, `--port`, `--dm-dir`,
`--open`, `--reinstall`) are in [DOCS.md](DOCS.md#run-locally).

**Release**: Actions > Release > Run workflow with a new tag, or push a `v*` tag. See
[DOCS.md](DOCS.md#releasing).

Design notes, the host contract Bard relies on and what is not built yet (Spotify login in the desktop app, for
example) are in [DOCS.md](DOCS.md).
