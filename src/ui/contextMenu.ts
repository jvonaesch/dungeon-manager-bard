import type { MouseEvent } from 'react';
import { openMenu, type MenuEntry } from '@dungeon-manager/host';

/**
 * Shows the app's own popup menu for a right-click, when the app offers it (older apps do not: the browser's menu then
 * stays). `entries` is built when the menu opens.
 */
export function showContextMenu(e: MouseEvent, label: string, entries: () => MenuEntry[]): void {
  if (typeof openMenu !== 'function') return;
  e.preventDefault();
  openMenu({ x: e.clientX, y: e.clientY }, entries(), label);
}
