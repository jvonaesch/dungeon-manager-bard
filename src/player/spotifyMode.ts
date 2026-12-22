/**
 * Whether Spotify plays inside Bard (Web Playback SDK) instead of controlling a Spotify device. The SDK needs DRM
 * (Widevine) and a desktop browser: a browser has it, the desktop app (Electron) and the Android app (WebView) do not.
 * Those two apps are recognised by what the host exposes to the page (`dungeonManagerDesktop` from the desktop
 * preload, Capacitor's native bridge on Android).
 */
export function sdkPlayerAvailable(env: object = globalThis): boolean {
  const w = env as { dungeonManagerDesktop?: unknown; Capacitor?: { isNativePlatform?: () => boolean } };
  return !w.dungeonManagerDesktop && !w.Capacitor?.isNativePlatform?.();
}
