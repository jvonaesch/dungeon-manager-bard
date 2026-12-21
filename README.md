# Bard for Dungeon Manager

An experimental extension for [Dungeon Manager](https://github.com/jvonaesch/DungeonManager) that plays music in the app: local files and Spotify login today (log in with one click; until Spotify approves the app for everyone only invited users can, see [DOCS.md](DOCS.md#spotify)). A toolbar icon opens a Music tab, and a playback bar can be shown across the bottom of the whole window. Details, status and the host contract it needs: [DOCS.md](DOCS.md).

```sh
npm install
npm run lint && npm run format:check && npm run typecheck && npm test && npm run build
```

`dist/bard-<version>.dmext` is imported in Dungeon Manager under Settings > App > Extensions. Needs a Dungeon Manager version with the extension UI slots and the command palette. It is a first-party extension: Settings > Extensions lists it and downloads it from the releases.
