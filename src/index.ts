import { createElement } from 'react';
import type { BardExtension } from './contract';
import { BardTab } from './ui/BardTab';
import { PlaybackBar } from './ui/PlaybackBar';
import { MusicIcon } from './ui/icons';
import { BARD_COMMANDS } from './commands';
import { BARD_VIEW } from './view';
import { finishLoginFromUrl } from './providers/spotify';

// Back from Spotify's login page: finish the login (a no-op otherwise).
void finishLoginFromUrl();

/**
 * Bard: a music extension. A toolbar icon opens the Bard tab; from there the playback bar across the bottom of the
 * window can be switched on. Local files play now; Spotify has its login only. See DOCS.md
 */
const bard: BardExtension = {
  id: 'bard',
  name: 'Bard',
  description: 'Listen to music in the app: local files and Spotify login, with a playback bar across the window.',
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
  shell: [{ id: 'bard.bar', placement: 'bottom', component: PlaybackBar }],
};

export default bard;
