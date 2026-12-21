import type { ComponentType, ReactNode } from 'react';

/**
 * The UI slots Bard needs from Dungeon Manager. The host's `Extension` type has none of them yet: until the core app
 * reads these fields (see DOCS.md#Host contract), an imported Bard loads but shows nothing. They are optional
 * additions to `Extension`, so the host API version does not change.
 */
export interface ToolbarItem {
  id: string;
  label: string;
  icon: ReactNode;
  /** Called when the toolbar button is clicked. */
  onClick: () => void;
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
}
