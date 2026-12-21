# Bard for Dungeon Manager

An experimental extension for [Dungeon Manager](https://github.com/jvonaesch/DungeonManager) that plays music in the app: local files today, Spotify, Deezer and YouTube as providers to come. A toolbar icon opens a Music tab, and a playback bar can be shown across the bottom of the whole window. Details, status and the host contract it needs: [DOCS.md](DOCS.md).

```sh
npm install
npm run lint && npm run format:check && npm run typecheck && npm test && npm run build
```

`dist/bard-<version>.dmext` is imported in Dungeon Manager under Settings > App > Extensions. Note: the toolbar icon, tab and bar only show once the app supports the UI slots described in DOCS.md.
