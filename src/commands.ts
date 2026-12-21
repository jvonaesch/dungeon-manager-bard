import { openExtensionView } from '@dungeon-manager/host';
import { BARD_VIEW } from './view';
import { nav } from './ui/nav';
import { player } from './player/playerStore';
import type { BardExtension } from './contract';

/** Command palette (Ctrl+P) entries; the host registers them with the extension and removes them with it. */
export const BARD_COMMANDS: NonNullable<BardExtension['commands']> = [
  { id: 'bard.open', title: 'Bard: Open music tab', run: () => void openExtensionView('bard', BARD_VIEW) },
  {
    id: 'bard.openQueue',
    title: 'Bard: Show queue',
    run: () => {
      nav.go({ page: 'queue' });
      void openExtensionView('bard', BARD_VIEW);
    },
  },
  {
    id: 'bard.toggleBar',
    title: 'Bard: Toggle playback bar',
    run: () => player.setBarEnabled(!player.getState().barEnabled),
  },
  {
    id: 'bard.playPause',
    title: 'Bard: Play / pause',
    when: () => player.getState().index >= 0,
    run: () => player.toggle(),
  },
  { id: 'bard.next', title: 'Bard: Next track', when: () => player.getState().index >= 0, run: () => player.next() },
  {
    id: 'bard.previous',
    title: 'Bard: Previous track',
    when: () => player.getState().index >= 0,
    run: () => player.previous(),
  },
];
