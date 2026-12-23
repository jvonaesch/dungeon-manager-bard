import type { ReactNode } from 'react';

/**
 * Bard's own icons, registered with the extension (`Extension.icons`) and used as `bard.<name>` by `Icon` and the
 * app's menus. Drawn like the app's set: 24×24 grid, strokes only (width and caps come from `Icon`).
 */
export const BARD_ICONS: Record<string, ReactNode> = {
  play: <path d="M8 5.5v13l11-6.5z" />,
  // Play with a line under it: the playlist plays after the current song (the setting), instead of replacing it.
  'play-continue': <path d="M8 4v11l10-5.5zM6 19.5h14" />,
  pause: <path d="M8.5 5v14M15.5 5v14" />,
  repeat: <path d="M17 3l4 4-4 4M3 12V10a3 3 0 013-3h15M7 21l-4-4 4-4M21 12v2a3 3 0 01-3 3H3" />,
  // Shuffle: two lines that cross (the one going down is broken where it passes behind), arrowheads at the right.
  shuffle: (
    <path d="M3 17h3.2c1.6 0 3-.8 3.9-2.1l3.8-5.8c.9-1.3 2.3-2.1 3.9-2.1H21M18 4l3 3-3 3M3 7h3.2c1.6 0 3 .8 3.9 2.1l1.3 2M12.6 12.9l1.3 2c.9 1.3 2.3 2.1 3.9 2.1H21M18 14l3 3-3 3" />
  ),
  // Shuffle off: exactly the shuffle arrows (same size and place, so the icon doesn't shift when toggled), with a
  // cross where they cross.
  'shuffle-off': (
    <>
      <mask id="bard-shuffle-off">
        <rect width="24" height="24" fill="white" stroke="none" />
        <circle cx="12" cy="12" r="5.8" fill="black" stroke="none" />
      </mask>
      <path
        mask="url(#bard-shuffle-off)"
        d="M3 17h3.2c1.6 0 3-.8 3.9-2.1l3.8-5.8c.9-1.3 2.3-2.1 3.9-2.1H21M18 4l3 3-3 3M3 7h3.2c1.6 0 3 .8 3.9 2.1l1.3 2M12.6 12.9l1.3 2c.9 1.3 2.3 2.1 3.9 2.1H21M18 14l3 3-3 3"
      />
      <path d="M9.6 9.6l4.8 4.8M14.4 9.6l-4.8 4.8" />
    </>
  ),
  // The last row of the list is also the bar of the plus (centred at x=16): the plus is part of the line.
  'queue-add': <path d="M4 6.5h11M4 12h7M4 17h16M16 13.5v7" />,
  // Add to queue turned upside down: the plus is on the first row (the song goes to the top) and part of its line.
  'queue-next': <path d="M4 17.5h11M4 12h7M4 7h16M16 3.5v7" />,
  // A list whose rest is replaced: the first line stays, a play triangle follows it.
  'play-after': <path d="M4 6.5h11M4 12h6M4 17.5h6M14 11.5l6 4.25-6 4.25z" />,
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
