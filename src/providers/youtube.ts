import type { MusicProvider } from '../player/types';

/**
 * YouTube stub (also the way to YouTube Music / Premium listening). The official route is Google sign-in (OAuth) for
 * search and playlists plus the IFrame Player API for playback; the terms require the player to stay visible, so the
 * playback bar will need a small video view. Nothing is built yet. See DOCS.md#Providers
 */
export const youtubeProvider: MusicProvider = {
  id: 'youtube',
  name: 'YouTube',
  auth: () => 'signed-out',
  playable: false,
  note: 'Not built yet: Google sign-in plus the IFrame Player API (the player must stay visible).',
};
