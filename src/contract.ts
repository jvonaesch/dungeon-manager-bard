import type { ComponentType, ReactNode } from 'react';

/** The UI slots Bard uses; they mirror `Extension` in Dungeon Manager (`src/systems/types.ts`). */
export interface ToolbarItem {
  id: string;
  label: string;
  icon: ReactNode;
  /** The id of one of the extension's views: the button opens it as a tab. */
  view?: string;
  onClick?: () => void;
}

/** A view the host can open as a tab (like a document tab, without a file). */
export interface ExtensionView {
  id: string;
  title: string;
  icon?: ReactNode;
  component: ComponentType;
}

/** A component the host renders once in the app shell, outside any tab (the playback bar). */
export interface ShellSlot {
  id: string;
  placement: 'bottom';
  component: ComponentType;
}

export interface BardExtension {
  id: string;
  name: string;
  description: string;
  toolbarItems?: ToolbarItem[];
  views?: ExtensionView[];
  shell?: ShellSlot[];
  /** Bard's own icons, used as `bard.<name>` (see `extensionIcons.tsx`). */
  icons?: Record<string, ReactNode>;
  /** Command palette commands; ids start with `<extension id>.`. */
  commands?: { id: string; title: string; shortcut?: string; when?: () => boolean; run: () => void | Promise<void> }[];
}
