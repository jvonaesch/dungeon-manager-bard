import type { ReactNode } from 'react';

/**
 * Bard's own icons, registered with the extension (`Extension.icons`) and used as `bard.<name>` by `Icon` and the
 * app's menus. Drawn like the app's set: 24×24 grid, strokes only (width and caps come from `Icon`).
 */
export const BARD_ICONS: Record<string, ReactNode> = {
  play: <path d="M8 5.5v13l11-6.5z" />,
  pause: <path d="M8.5 5v14M15.5 5v14" />,
  repeat: <path d="M17 3l4 4-4 4M3 12V10a3 3 0 013-3h15M7 21l-4-4 4-4M21 12v2a3 3 0 01-3 3H3" />,
  // The last row of the list and the bar of the plus are one line.
  'queue-add': <path d="M4 6.5h11M4 12h7M4 17h16.5M17 13.5v7" />,
  pin: <path d="M9 3.5h6l-1 5.5 3 3.25v1.75H7v-1.75L10 9zM12 14v7" />,
  unpin: <path d="M9 3.5h6l-1 5.5 3 3.25v1.75H7v-1.75L10 9zM12 14v7M4.5 4.5l15 15" />,
  'tiles-big': (
    <>
      <rect x="3.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="3.5" width="7" height="7" rx="2" />
      <rect x="3.5" y="13.5" width="7" height="7" rx="2" />
      <rect x="13.5" y="13.5" width="7" height="7" rx="2" />
    </>
  ),
  'tiles-small': (
    <>
      <rect x="3.5" y="3.5" width="4" height="4" rx="1.2" />
      <rect x="10" y="3.5" width="4" height="4" rx="1.2" />
      <rect x="16.5" y="3.5" width="4" height="4" rx="1.2" />
      <rect x="3.5" y="10" width="4" height="4" rx="1.2" />
      <rect x="10" y="10" width="4" height="4" rx="1.2" />
      <rect x="16.5" y="10" width="4" height="4" rx="1.2" />
      <rect x="3.5" y="16.5" width="4" height="4" rx="1.2" />
      <rect x="10" y="16.5" width="4" height="4" rx="1.2" />
      <rect x="16.5" y="16.5" width="4" height="4" rx="1.2" />
    </>
  ),
  rows: (
    <>
      <rect x="3.5" y="4" width="4" height="4" rx="1.2" />
      <path d="M11 6h9.5" />
      <rect x="3.5" y="10" width="4" height="4" rx="1.2" />
      <path d="M11 12h9.5" />
      <rect x="3.5" y="16" width="4" height="4" rx="1.2" />
      <path d="M11 18h9.5" />
    </>
  ),
};
