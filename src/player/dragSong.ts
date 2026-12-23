import type { Track } from './types';

/**
 * The song being dragged from a playlist or album into the queue, possibly in another Bard tab (Ctrl+Shift on the
 * toolbar button opens one more): every tab runs in the same page, so a variable is enough to hand it over.
 */
let dragged: Track | null = null;

export function startSongDrag(track: Track): void {
  dragged = track;
}

export function draggedSong(): Track | null {
  return dragged;
}

export function endSongDrag(): void {
  dragged = null;
}
