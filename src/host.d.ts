/** The part of Dungeon Manager's host API (`@dungeon-manager/host`) that Bard uses. The app provides it at run time. */
declare module '@dungeon-manager/host' {
  export function openExtensionView(extensionId: string, viewId: string, options?: { newWindow?: boolean }): boolean;

  /** An icon of the app's set (`pin`, `trash`, …) or of an extension as `<extension id>.<name>` (`bard.play`). */
  export type AnyIconName = string;

  export function Icon(props: { name: AnyIconName; size?: number; label?: string }): import('react').ReactElement;

  /** An entry of the app's popup menu (the one of the right-click menus). */
  export type MenuEntry =
    | { label: string; icon?: AnyIconName; danger?: boolean; disabled?: boolean; onSelect: () => void }
    | { label: string; icon?: AnyIconName; disabled?: boolean; danger?: boolean; submenu: MenuEntry[] }
    | 'separator';

  /**
   * Opens the app's popup menu at a point. Hosts older than the one that added it lack it: it is then `undefined`, so
   * check `typeof openMenu === 'function'` before calling.
   */
  export interface OAuthSession {
    /** The address the provider sends the user back to. */
    redirectUri: string;
    /** The query parameters of the answer; rejects when cancelled or after a timeout. */
    result: Promise<URLSearchParams>;
    cancel(): void;
  }

  /**
   * Logs in to an online service in the system browser (desktop and Android apps): `buildUrl` gets the redirect address
   * and returns the login address. Answers null where the page can redirect itself (the web). Hosts older than the one
   * that added it lack it: it is then `undefined`.
   */
  export const beginOAuth:
    ((buildUrl: (redirectUri: string) => string | Promise<string>) => Promise<OAuthSession | null>) | undefined;

  /** The fixed redirect address of the desktop and Android apps, null on the web (`undefined` on older hosts). */
  /** Where the app runs. Missing in an app older than this export. */
  export const hostPlatform: (() => 'desktop' | 'android' | 'web') | undefined;

  export const oauthRedirectUri: (() => string | null) | undefined;

  export const openMenu: ((at: { x: number; y: number }, items: MenuEntry[], label?: string) => void) | undefined;
}
