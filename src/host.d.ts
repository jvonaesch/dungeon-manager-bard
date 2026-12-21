/** The part of Dungeon Manager's host API (`@dungeon-manager/host`) that Bard uses. The app provides it at run time. */
declare module '@dungeon-manager/host' {
  export function openExtensionView(extensionId: string, viewId: string): boolean;
}
