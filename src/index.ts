import { createElement } from 'react';
import type { BardExtension } from './contract';
import { BardTab } from './ui/BardTab';
import { PlaybackBar } from './ui/PlaybackBar';
import { MusicIcon } from './ui/icons';
import { BARD_COMMANDS } from './commands';
import { BARD_VIEW } from './view';

/**
 * Bard: a music extension. A toolbar icon opens the Bard tab; from there the playback bar across the bottom of the
 * window can be switched on. Local files play now; Spotify, Deezer and YouTube are provider stubs. See DOCS.md
 */
const bard: BardExtension = {
  id: 'bard',
  name: 'Bard',
  description:
    'Listen to music in the app: local files, Spotify, Deezer and YouTube, with a playback bar across the window.',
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
