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
 * Whether Spotify plays inside Bard (Web Playback SDK) instead of controlling a Spotify device. The SDK needs DRM
 * (Widevine): a browser has it, the desktop app (Electron) and the Android app (WebView) do not.
 */
export function sdkPlayerAvailable(where: Platform = platform()): boolean {
  return where === 'web';
}
