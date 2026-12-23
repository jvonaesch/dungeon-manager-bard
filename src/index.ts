import { createElement } from 'react';
import type { BardExtension } from './contract';
import { BardTab } from './ui/BardTab';
import { PlaybackBar } from './ui/PlaybackBar';
import { MusicIcon } from './ui/icons';
import { BARD_COMMANDS } from './commands';
import { BARD_ICONS } from './extensionIcons';
import { BARD_VIEW } from './view';
import { openExtensionView } from '@dungeon-manager/host';
import { nav } from './ui/nav';
import { watchRemotePlayback } from './player/adoptRemote';
import { finishLoginFromUrl, lastLoginError } from './providers/spotify';

// Back from Spotify's login page: finish the login (a no-op otherwise) and open the library (or show what went wrong).
void finishLoginFromUrl().then((done) => {
  if (!done && !lastLoginError()) return;
  nav.go({ page: 'library' });
  openExtensionView('bard', BARD_VIEW);
});

// Music that already plays on the user's Spotify device shows in the bar from the start (remote control only).
watchRemotePlayback();

/**
 * Bard: a music extension. A toolbar icon opens the Bard tab; the tab shows your Spotify library as panels, a queue and the settings. Music plays through a
 * bar across the bottom of the window that shows while something is loaded (it can be switched off). Local files and
 * Spotify (Premium) play. See DOCS.md
 */
const bard: BardExtension = {
  id: 'bard',
  name: 'Bard',
  description:
    'Listen to music in the app: local files and your Spotify library, with a playback bar across the window.',
  toolbarItems: [
    {
      id: 'bard.open',
      label: 'Music',
      icon: createElement(MusicIcon),
      view: BARD_VIEW,
    },
  ],
  views: [{ id: BARD_VIEW, title: 'Music', icon: createElement(MusicIcon), component: BardTab }],
  commands: BARD_COMMANDS,
  icons: BARD_ICONS,
  shell: [{ id: 'bard.bar', placement: 'bottom', component: PlaybackBar }],
};

export default bard;
