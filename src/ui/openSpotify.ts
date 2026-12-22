export const SPOTIFY_WEB = 'https://open.spotify.com/';
const WAIT = 1500;

/**
 * Opens Spotify: the app when there is one (the `spotify:` link), otherwise the website. A browser gives no answer
 * on whether a custom link was handled, so it is read from the page losing focus or being hidden (which is what
 * the Spotify app opening does); if neither happens within a moment, the website opens in a new tab instead.
 */
export function openSpotify(): void {
  let left = false;
  const mark = () => {
    left = true;
  };
  const watch = () => document.visibilityState === 'hidden' && mark();
  window.addEventListener('blur', mark);
  document.addEventListener('visibilitychange', watch);
  const link = document.createElement('a');
  link.href = 'spotify:';
  link.rel = 'noopener';
  document.body.append(link);
  link.click();
  link.remove();
  setTimeout(() => {
    window.removeEventListener('blur', mark);
    document.removeEventListener('visibilitychange', watch);
    if (!left) window.open(SPOTIFY_WEB, '_blank', 'noopener,noreferrer');
  }, WAIT);
}
