export type VfsNodeType = 'file' | 'folder';
export type FileTagId = 'important' | 'work' | 'personal' | 'idea';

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
  tags?: FileTagId[];
  starred?: boolean;
}

export type ClipboardEntryKind = 'text' | 'code' | 'link' | 'math';

export interface ClipboardHistoryEntry {
  id: string;
  text: string;
  kind: ClipboardEntryKind;
  copiedAt: number;
  pinned?: boolean;
  source?: string;
}

export type AppId =
  | 'files'
  | 'hwp'
  | 'word'
  | 'excel'
  | 'powerpoint'
  | 'editor'
  | 'terminal'
  | 'viewer'
  | 'kanban'
  | 'whiteboard'
  | 'excalidraw'
  | 'photostudio'
  | 'media'
  | 'converter'
  | 'ruffle'
  | 'blocknote'
  | 'calendar'
  | 'notes'
  | 'calculator'
  | 'viewer3d'
  | 'python'
  | 'sqlite'
  | 'cyberchef'
  | 'qrstudio'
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
  spaceId?: string;
}

export interface DesktopSpace {
  id: string;
  name: string;
}

export interface LayoutPresetWindowSpec {
  appId: AppId;
  rx: number;
  ry: number;
  rw: number;
  rh: number;
  snapZone?: SnapZone;
  payload?: WindowPayload;
  title?: string;
}

export interface WorkspaceLayoutPreset {
  id: string;
  name: string;
  description: string;
  builtIn?: boolean;
  windows: LayoutPresetWindowSpec[];
}

export type ThemeMode = 'dark' | 'light';
export type AccentName = 'ocean' | 'emerald' | 'amber' | 'coral' | 'slate';
export type DockSize = 'compact' | 'normal' | 'large';
export type ShellModePreference = 'auto' | 'desktop' | 'mobile';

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

export type KanbanColumnId = 'todo' | 'in_progress' | 'review' | 'done';
export type KanbanPriority = 'low' | 'medium' | 'high';

export interface KanbanCard {
  id: string;
  column: KanbanColumnId;
  title: string;
  description: string;
  priority: KanbanPriority;
  tag: string;
  dueDate?: string;
  createdAt: number;
}

export interface DesktopWidgetsConfig {
  showClock: boolean;
  showPomodoro: boolean;
  showTodo: boolean;
  clockPos: { x: number; y: number };
  pomodoroPos: { x: number; y: number };
  todoPos: { x: number; y: number };
}

export interface FileVersionEntry {
  id: string;
  savedAt: number;
  size: number;
  content: string;
}

export interface CryptoPromptState {
  mode: 'encrypt' | 'decrypt';
  targetPath: string;
}
