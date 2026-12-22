import { useEffect, useState } from 'react';

/** Spotify's own colour, which its guidelines name as the background when the artwork's colour can't be read. */
export const SPOTIFY_BLACK = '#191414';

interface Colors {
  /** Darkened enough for white text on it (the playing view's background). */
  dark: string;
  /** The artwork's average colour as it is. */
  raw: string;
}
const cache = new Map<string, Colors>();
const FALLBACK: Colors = { dark: SPOTIFY_BLACK, raw: SPOTIFY_BLACK };

/** The artwork's average colour, darkened enough for white text on it; Spotify black when it can't be read. */
function extract(url: string): Promise<Colors> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => resolve(FALLBACK);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 8;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(FALLBACK);
        ctx.drawImage(img, 0, 0, 8, 8);
        const px = ctx.getImageData(0, 0, 8, 8).data;
        let r = 0;
        let g = 0;
        let b = 0;
        for (let i = 0; i < px.length; i += 4) {
          r += px[i];
          g += px[i + 1];
          b += px[i + 2];
        }
        const n = px.length / 4;
        [r, g, b] = [r / n, g / n, b / n];
        // Keep it dark: scale down until its luminance is low enough for white text.
        const lum = (0.2126 * r + 0.7152 * g + 0.0722 * b) / 255;
        const k = lum > 0.25 ? 0.25 / lum : 1;
        const rgb = (m: number) => `rgb(${Math.round(r * m)} ${Math.round(g * m)} ${Math.round(b * m)})`;
        resolve({ dark: rgb(k), raw: rgb(1) });
      } catch {
        resolve(FALLBACK); // an image the page may not read (no CORS)
      }
    };
    img.src = url;
  });
}

function useColors(url: string | undefined): Colors {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!url || cache.has(url)) return;
    let stale = false;
    void extract(url).then((colors) => {
      cache.set(url, colors);
      if (!stale) bump((x) => x + 1);
    });
    return () => {
      stale = true;
    };
  }, [url]);
  return (url && cache.get(url)) || FALLBACK;
}

/** The background colour for a Spotify song's playing view, taken from its artwork (Spotify's guidelines). */
export const useArtworkColor = (url: string | undefined): string => useColors(url).dark;

/** The artwork's own average colour, for judging how bright the cover is. */
export const useCoverColor = (url: string | undefined): string => useColors(url).raw;

function luminance(color: string): number {
  const hex = /^#([0-9a-f]{2})([0-9a-f]{2})([0-9a-f]{2})$/i.exec(color);
  const rgb = hex ? hex.slice(1).map((h) => parseInt(h, 16)) : (color.match(/\d+/g) ?? []).slice(0, 3).map(Number);
  const [r, g, b] = rgb.map((v) => {
    const c = v / 255;
    return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * r + 0.7152 * g + 0.0722 * b;
}

/**
 * The pill's colours for a link to Spotify, only ever Spotify black with white, or white with Spotify black: the
 * first, unless the colour it sits on (the cover's) is bright, when they flip.
 */
export function spotifyScheme(background: string): { bg: string; fg: string } {
  return luminance(background) >= 0.5 ? { bg: '#fff', fg: SPOTIFY_BLACK } : { bg: SPOTIFY_BLACK, fg: '#fff' };
}
