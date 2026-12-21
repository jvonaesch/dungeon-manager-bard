import type { MusicProvider } from '../player/types';

/**
 * Deezer stub. Deezer's public API only plays 30-second previews and (as far as known) no longer registers new
 * third-party apps, so the login and the full playback are open questions. See DOCS.md#Providers
 */
export const deezerProvider: MusicProvider = {
  id: 'deezer',
  name: 'Deezer',
  auth: () => 'signed-out',
  playable: false,
  note: 'Not built yet: needs a Deezer app registration, which may no longer be possible.',
};
