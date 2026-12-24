import { hostPlatform, oauthRedirectUri } from '@dungeon-manager/host';

export type Platform = 'desktop' | 'android' | 'web';

/**
 * Where Bard runs, from the host API. An app older than `hostPlatform` has only `oauthRedirectUri`, which is non-null
 * in the desktop and Android apps and null on the web.
 */
export function platform(): Platform {
  if (typeof hostPlatform === 'function') return hostPlatform();
  return typeof oauthRedirectUri === 'function' && oauthRedirectUri() ? 'desktop' : 'web';
}

/**
 * A browser on a phone or tablet. Spotify does not support the Web Playback SDK in mobile browsers.
 */
export function mobileBrowser(
  nav: Pick<Navigator, 'userAgent'> & { userAgentData?: { mobile?: boolean } } = navigator,
): boolean {
  if (typeof nav.userAgentData?.mobile === 'boolean') return nav.userAgentData.mobile;
  return /Android|iPhone|iPad|iPod|Mobile/i.test(nav.userAgent);
}

/**
 * Whether Spotify plays inside Bard (Web Playback SDK) instead of controlling a Spotify device. The SDK needs DRM
 * (Widevine) and a desktop browser: a desktop browser has it; the desktop app (Electron), the Android app (WebView) and
 * mobile browsers do not (or Spotify does not support the SDK there).
 */
export function sdkPlayerAvailable(where: Platform = platform(), mobile: boolean = mobileBrowser()): boolean {
  return where === 'web' && !mobile;
}

const HERE_KEY = 'bard.spotify.here';

/** Whether the user chose to let Bard play the sound itself in this browser (instead of controlling their Spotify app). */
export const playInBrowser = (store: Pick<Storage, 'getItem'> = localStorage): boolean =>
  store.getItem(HERE_KEY) === '1';
export function setPlayInBrowser(on: boolean, store: Pick<Storage, 'setItem' | 'removeItem'> = localStorage): void {
  if (on) store.setItem(HERE_KEY, '1');
  else store.removeItem(HERE_KEY);
}

/**
 * Whether Spotify plays inside Bard now: the browser can do it (`sdkPlayerAvailable`) and the user chose it. The default
 * is to control the Spotify app, as Spotify's guidelines ask where its app exists: it is the app that already plays,
 * has the user's devices, and does not take the playback away from them.
 */
export function sdkPlayerActive(where?: Platform, mobile?: boolean, store?: Pick<Storage, 'getItem'>): boolean {
  return sdkPlayerAvailable(where, mobile) && playInBrowser(store);
}
