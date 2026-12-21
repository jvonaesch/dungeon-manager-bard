/** The part of Dungeon Manager's host API (`@dungeon-manager/host`) that Bard uses. The app provides it at run time. */
declare module '@dungeon-manager/host' {
  export function openExtensionView(extensionId: string, viewId: string): boolean;

  /** An entry of the app's popup menu (the one of the right-click menus). */
  export type MenuEntry =
    | { label: string; danger?: boolean; disabled?: boolean; onSelect: () => void }
    | { label: string; disabled?: boolean; danger?: boolean; submenu: MenuEntry[] }
    | 'separator';

  /**
   * Opens the app's popup menu at a point. Hosts older than the one that added it lack it: it is then `undefined`, so
   * check `typeof openMenu === 'function'` before calling.
   */
  export const openMenu: ((at: { x: number; y: number }, items: MenuEntry[], label?: string) => void) | undefined;
}
