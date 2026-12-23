# Bard for Dungeon Manager

> **AI disclaimer**: Large parts of this project, including most of its code, tests and documentation, were written
> with AI (Claude, through Claude Code). It is experimental, so expect bugs.

Bard is an extension for [Dungeon Manager](https://github.com/jvonaesch/DungeonManager) that plays music at the table,
from your Spotify library or from audio files on your device. It adds a **Music tab** and a **playback bar** that keeps
the music going while you use other tabs.

## What it does

- **Your Spotify library**: log in and browse your playlists, saved albums and Liked Songs; search them, open an album,
  playlist or artist and play any song.
- **Playback bar**: play, pause, skip, repeat, position and volume at the bottom of the window. Press the bar to open a
  **now-playing page** with the big cover and every control, including shuffle (on by default).
- **Queue**: add songs with _Add to queue_ or _Play next_ (right-click, or swipe a song on a phone) and drag them into
  the order you want.
- **Local files**: add audio files to the queue and play them without any account.
- **Phone friendly**: a layout for small screens, with swipe gestures on songs.
- **Several tabs**: Ctrl+Shift on the toolbar button opens another Music tab, for example to drag songs from a
  playlist into the queue.
- **Fits the app**: it uses Dungeon Manager's themes, buttons and menus, and has commands in the command palette
  (Ctrl+P).

## Spotify

Playing Spotify songs needs **Spotify Premium**. Log in with the button in the tab. In a browser Bard plays in the page;
in the desktop and Android apps (and in a phone's browser) it controls one of your Spotify devices, which you pick under
_Settings_. Until Spotify approves the app for everyone, only people on its allowlist can log in. Spotify content is
only used to play it and never to train or feed an AI model. See the [terms](https://jvonaesch.github.io/dungeon-manager-bard/terms/)
and [privacy notice](https://jvonaesch.github.io/dungeon-manager-bard/privacy/).

## Install

Download `bard-<version>.dmext` from the [Releases](https://github.com/jvonaesch/dungeon-manager-bard/releases) page
and import it in Dungeon Manager under Settings > App > Extensions, or let Settings > Extensions download it.

## For developers

Build, try it in the real app, release and the design notes are in [DOCS.md](DOCS.md).
