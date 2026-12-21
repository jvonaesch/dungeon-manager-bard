import { player } from './player/playerStore';

/**
 * TODO(command palette): another thread is building the Ctrl+P palette and `registerCommand` in the core app. When it
 * lands, register these there and add `commands` to the extension (see DOCS.md#Command palette). Nothing here is wired
 * up yet on purpose.
 */
export const BARD_COMMANDS = [
  { id: 'bard.open', title: 'Bard: Open music tab' },
  {
    id: 'bard.toggleBar',
    title: 'Bard: Toggle playback bar',
    run: () => player.setBarOpen(!player.getState().barOpen),
  },
  { id: 'bard.playPause', title: 'Bard: Play / pause', run: () => player.toggle() },
  { id: 'bard.next', title: 'Bard: Next track', run: () => player.next() },
  { id: 'bard.previous', title: 'Bard: Previous track', run: () => player.previous() },
] as const;
