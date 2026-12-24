import type { KeyboardEvent } from 'react';
import type { Player } from '../player/playerStore';

/** Elements that use the space key themselves (typing, pressing, toggling); it is left to them. */
const OWN_SPACE =
  'input:not([type="range"]), textarea, select, button, a[href], summary, [contenteditable]:not([contenteditable="false"]), [role="button"], [role="switch"], [role="menuitem"], [role="option"]';

/**
 * Space pauses or plays while the focus is anywhere inside the element that gets this handler (the tab, the bar), unless
 * the focused element needs the key for itself. Does nothing when no track is loaded.
 */
export function spaceToggle(p: Player) {
  return (e: KeyboardEvent) => {
    if (e.key !== ' ' || e.defaultPrevented || e.ctrlKey || e.metaKey || e.altKey || e.shiftKey) return;
    if ((e.target as HTMLElement).closest(OWN_SPACE)) return;
    if (p.getState().index < 0) return;
    e.preventDefault();
    p.toggle();
  };
}
