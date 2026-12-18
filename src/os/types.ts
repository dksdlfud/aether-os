export type VfsNodeType = 'file' | 'folder';

export interface VfsNode {
  path: string;
  name: string;
  parentPath: string | null;
  type: VfsNodeType;
  mimeType: string;
  size: number;
  content?: string;
  createdAt: number;
  updatedAt: number;
  trashedFrom?: string;
  trashedName?: string;
  desktopPos?: { x: number; y: number };
}

export type AppId =
  | 'files'
  | 'editor'
  | 'terminal'
  | 'media'
  | 'notes'
  | 'calculator'
  | 'settings';

export type SnapZone = 'left' | 'right' | 'top' | 'tl' | 'tr' | 'bl' | 'br' | null;

export interface WindowPayload {
  filePath?: string;
  initialDir?: string;
  initialTab?: string;
}

export interface WindowBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface WindowInstance {
  id: string;
  appId: AppId;
  title: string;
  x: number;
  y: number;
  width: number;
  height: number;
  minWidth: number;
  minHeight: number;
  zIndex: number;
  isMinimized: boolean;
  isMaximized: boolean;
  snapZone: SnapZone;
  restoreBounds?: WindowBounds;
  payload?: WindowPayload;
}

export type ThemeMode = 'dark' | 'light';
export type AccentName = 'ocean' | 'emerald' | 'amber' | 'coral' | 'slate';
export type DockSize = 'compact' | 'normal' | 'large';

export interface ContextMenuItem {
  id: string;
  label: string;
  shortcut?: string;
  danger?: boolean;
  disabled?: boolean;
  dividerBefore?: boolean;
  onClick: () => void;
}

export interface ContextMenuState {
  x: number;
  y: number;
  items: ContextMenuItem[];
}

export interface OsNotification {
  id: string;
  title: string;
  message: string;
  timestamp: number;
  type: 'info' | 'success' | 'warning';
  read?: boolean;
}

export interface StickyNoteItem {
  id: string;
  title: string;
  content: string;
  tone: 'sand' | 'sky' | 'mint' | 'rose';
  todos: { id: string; text: string; done: boolean }[];
  updatedAt: number;
}
