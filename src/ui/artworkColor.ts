import { useEffect, useState } from 'react';

/** Spotify's own colour, which its guidelines name as the background when the artwork's colour can't be read. */
export const SPOTIFY_BLACK = '#191414';

const cache = new Map<string, string>();

/** The artwork's average colour, darkened enough for white text on it; Spotify black when it can't be read. */
function extract(url: string): Promise<string> {
  return new Promise((resolve) => {
    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onerror = () => resolve(SPOTIFY_BLACK);
    img.onload = () => {
      try {
        const canvas = document.createElement('canvas');
        canvas.width = canvas.height = 8;
        const ctx = canvas.getContext('2d');
        if (!ctx) return resolve(SPOTIFY_BLACK);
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
        resolve(`rgb(${Math.round(r * k)} ${Math.round(g * k)} ${Math.round(b * k)})`);
      } catch {
        resolve(SPOTIFY_BLACK); // an image the page may not read (no CORS)
      }
    };
    img.src = url;
  });
}

/** The background colour for a Spotify song's playing view, taken from its artwork (Spotify's guidelines). */
export function useArtworkColor(url: string | undefined): string {
  const [, bump] = useState(0);
  useEffect(() => {
    if (!url || cache.has(url)) return;
    let stale = false;
    void extract(url).then((color) => {
      cache.set(url, color);
      if (!stale) bump((x) => x + 1);
    });
    return () => {
      stale = true;
    };
  }, [url]);
  return (url && cache.get(url)) || SPOTIFY_BLACK;
}
