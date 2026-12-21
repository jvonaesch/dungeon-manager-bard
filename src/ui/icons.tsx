import type { ReactNode } from 'react';

/** Small inline icons (the host's icon set has no music icons and an extension brings its own). */
function Svg({ children }: { children: ReactNode }) {
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.8"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      {children}
    </svg>
  );
}

export const MusicIcon = () => (
  <Svg>
    <path d="M9 18V5l11-2v13" />
    <circle cx="6" cy="18" r="3" />
    <circle cx="17" cy="16" r="3" />
  </Svg>
);
export const PlayIcon = () => (
  <Svg>
    <path d="M7 4l13 8-13 8z" />
  </Svg>
);
export const PauseIcon = () => (
  <Svg>
    <path d="M8 5v14M16 5v14" />
  </Svg>
);
export const PrevIcon = () => (
  <Svg>
    <path d="M6 5v14M19 5L9 12l10 7z" />
  </Svg>
);
export const NextIcon = () => (
  <Svg>
    <path d="M18 5v14M5 5l10 7-10 7z" />
  </Svg>
);
export const RepeatIcon = () => (
  <Svg>
    <path d="M17 2l4 4-4 4M3 11V9a3 3 0 013-3h15M7 22l-4-4 4-4M21 13v2a3 3 0 01-3 3H3" />
  </Svg>
);
export const CloseIcon = () => (
  <Svg>
    <path d="M6 6l12 12M18 6L6 18" />
  </Svg>
);
