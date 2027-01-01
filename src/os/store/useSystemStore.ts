import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AccentName,
  ClipboardEntryKind,
  ClipboardHistoryEntry,
  ContextMenuState,
  CryptoPromptState,
  DesktopWidgetsConfig,
  DockSize,
  FileVersionEntry,
  KanbanCard,
  KanbanColumnId,
  OsNotification,
  ShellModePreference,
  StickyNoteItem,
  ThemeMode,
} from '../types';

function classifyClipboardText(text: string): ClipboardEntryKind {
  const t = text.trim();
  if (/^https?:\/\/\S+$/i.test(t) || /^mailto:\S+$/i.test(t)) return 'link';
  if (/^-?\d+(?:\.\d+)?(?:e[+-]?\d+)?(?:\s*[°%a-zA-Z/]+)?$/i.test(t)) return 'math';
  if (
    /[{};=>]/.test(t) &&
    (t.includes('\n') || /\b(const|let|var|function|import|export|def|class|SELECT|return)\b/.test(t))
  ) {
    return 'code';
  }
  return 'text';
}

interface SystemState {
  theme: ThemeMode;
  accent: AccentName;
  wallpaper: string;
  dockSize: DockSize;
  glassBlur: boolean;
  soundEnabled: boolean;
  username: string;
  lockPasscode: string;
  isLocked: boolean;
  shellMode: ShellModePreference;
  desktopSnapToGrid: boolean;
  systemFont: string;
  monoFont: string;

  spotlightOpen: boolean;
  controlCenterOpen: boolean;
  calendarOpen: boolean;
  notificationCenterOpen: boolean;
  startMenuOpen: boolean;
  windowSwitcherOpen: boolean;
  cheatSheetOpen: boolean;
  clipboardOpen: boolean;
  screenCaptureOpen: boolean;
  contextMenu: ContextMenuState | null;
  cryptoPrompt: CryptoPromptState | null;
  quickLookPath: string | null;

  notifications: OsNotification[];
  toasts: OsNotification[];
  notes: StickyNoteItem[];
  kanbanCards: KanbanCard[];
  widgets: DesktopWidgetsConfig;
  fileVersions: Record<string, FileVersionEntry[]>;
  clipboardHistory: ClipboardHistoryEntry[];

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setAccent: (accent: AccentName) => void;
  setWallpaper: (url: string) => void;
  setDockSize: (size: DockSize) => void;
  setGlassBlur: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setUsername: (name: string) => void;
  setLockPasscode: (code: string) => void;
  setShellMode: (mode: ShellModePreference) => void;
  setDesktopSnapToGrid: (enabled: boolean) => void;
  setSystemFont: (fontFamily: string) => void;
  setMonoFont: (fontFamily: string) => void;
  lockScreen: () => void;
  unlockScreen: (code?: string) => boolean;

  setSpotlightOpen: (open: boolean) => void;
  setControlCenterOpen: (open: boolean) => void;
  setCalendarOpen: (open: boolean) => void;
  setNotificationCenterOpen: (open: boolean) => void;
  setStartMenuOpen: (open: boolean) => void;
  setWindowSwitcherOpen: (open: boolean) => void;
  setCheatSheetOpen: (open: boolean) => void;
  setClipboardOpen: (open: boolean) => void;
  setScreenCaptureOpen: (open: boolean) => void;
  closeAllPopovers: () => void;

  openContextMenu: (x: number, y: number, items: ContextMenuState['items']) => void;
  closeContextMenu: () => void;

  openCryptoPrompt: (prompt: CryptoPromptState) => void;
  closeCryptoPrompt: () => void;

  openQuickLook: (path: string) => void;
  closeQuickLook: () => void;

  notify: (title: string, message: string, type?: OsNotification['type']) => void;
  dismissToast: (id: string) => void;
  clearNotifications: () => void;

  addNote: () => string;
  updateNote: (id: string, patch: Partial<StickyNoteItem>) => void;
  deleteNote: (id: string) => void;

  addKanbanCard: (card: Omit<KanbanCard, 'id' | 'createdAt'>) => string;
  updateKanbanCard: (id: string, patch: Partial<KanbanCard>) => void;
  moveKanbanCard: (id: string, targetCol: KanbanColumnId) => void;
  deleteKanbanCard: (id: string) => void;

  updateWidgets: (patch: Partial<DesktopWidgetsConfig>) => void;

  recordFileVersion: (path: string, content: string) => void;
  getFileVersions: (path: string) => FileVersionEntry[];

  recordClipboardText: (text: string, source?: string) => void;
  togglePinClipboard: (id: string) => void;
  deleteClipboardEntry: (id: string) => void;
  clearUnpinnedClipboard: () => void;
}

const DEFAULT_NOTES: StickyNoteItem[] = [
  {
    id: 'note-welcome',
    title: '개인 웹 OS 체크리스트',
    content: '자주 쓰는 아이디어와 할 일을 이곳에 기록하세요. 브라우저 및 Google Drive에 자동 저장됩니다.',
    tone: 'sand',
    todos: [
      { id: 't1', text: 'Ctrl + K 로 Spotlight 실행해 보기', done: true },
      { id: 't2', text: '바탕화면 위젯(시계·뽀모도로·할 일) 활용해 보기', done: false },
      { id: 't3', text: '중요 파일을 우클릭해 AES-256 암호화 잠금 테스트', done: false },
      { id: 't4', text: 'F1 키로 단축키 치트시트 확인하기', done: false },
    ],
    updatedAt: Date.now(),
  },
  {
    id: 'note-ideas',
    title: '프로젝트 아이디어 노트',
    content: 'CodePad에서 마크다운 문서를 작성하고 버전 히스토리로 이전 저장본을 언제든 복원할 수 있습니다.',
    tone: 'sky',
    todos: [
      { id: 't5', text: '화이트보드에서 스케치 후 PNG로 저장해 보기', done: false },
    ],
    updatedAt: Date.now() - 3600_000,
  },
];

const DEFAULT_KANBAN: KanbanCard[] = [
  {
    id: 'kb-1',
    column: 'todo',
    title: '개인 백업 루틴 점검',
    description: '중요 설정 및 보안 문서를 AES-256(.enc)으로 잠그고 Drive 동기화 확인',
    priority: 'high',
    tag: '보안',
    dueDate: '이번 주',
    createdAt: Date.now() - 7200_000,
  },
  {
    id: 'kb-2',
    column: 'in_progress',
    title: 'AetherOS 워크스페이스 커스터마이징',
    description: '바탕화면 위젯 배치 및 자주 쓰는 마크다운 노트 템플릿 구성',
    priority: 'medium',
    tag: '시스템',
    createdAt: Date.now() - 3600_000,
  },
  {
    id: 'kb-3',
    column: 'review',
    title: '월간 지출 CSV 데이터 정리',
    description: '데이터 뷰어 앱에서 CSV 표 편집 및 합계 점검',
    priority: 'low',
    tag: '데이터',
    createdAt: Date.now() - 1800_000,
  },
  {
    id: 'kb-4',
    column: 'done',
    title: 'Google Drive 실시간 동기화 구축',
    description: '어디서 접속하든 동일한 파일과 화면 설정 유지 완료',
    priority: 'high',
    tag: '클라우드',
    createdAt: Date.now() - 86400_000,
  },
];

export const DEFAULT_WIDGETS: DesktopWidgetsConfig = {
  showClock: true,
  showPomodoro: false,
  showTodo: false,
  clockPos: { x: -1, y: 24 },
  pomodoroPos: { x: -1, y: 164 },
  todoPos: { x: -1, y: 344 },
};

export const useSystemStore = create<SystemState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      accent: 'ocean',
      wallpaper: `${import.meta.env.BASE_URL}wallpapers/golden-gate.jpg`,
      dockSize: 'normal',
      glassBlur: true,
      soundEnabled: true,
      username: '내 워크스페이스',
      lockPasscode: '',
      isLocked: false,
      shellMode: 'auto',
      desktopSnapToGrid: true,
      systemFont: '',
      monoFont: '',

      spotlightOpen: false,
      controlCenterOpen: false,
      calendarOpen: false,
      notificationCenterOpen: false,
      startMenuOpen: false,
      windowSwitcherOpen: false,
      cheatSheetOpen: false,
      clipboardOpen: false,
      screenCaptureOpen: false,
      contextMenu: null,
      cryptoPrompt: null,
      quickLookPath: null,

      notifications: [
        {
          id: 'boot-welcome',
          title: 'AetherOS 준비 완료',
          message: '가상 파일 시스템 및 세션 복원 엔진이 활성화되었습니다.',
          timestamp: Date.now(),
          type: 'success',
          read: true,
        },
      ],
      toasts: [],
      notes: DEFAULT_NOTES,
      kanbanCards: DEFAULT_KANBAN,
      widgets: DEFAULT_WIDGETS,
      fileVersions: {},
      clipboardHistory: [],

      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
      setAccent: (accent) => set({ accent }),
      setWallpaper: (wallpaper) => set({ wallpaper }),
      setDockSize: (dockSize) => set({ dockSize }),
      setGlassBlur: (glassBlur) => set({ glassBlur }),
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      setUsername: (username) => set({ username }),
      setLockPasscode: (lockPasscode) => set({ lockPasscode }),
      setShellMode: (shellMode) => set({ shellMode }),
      setDesktopSnapToGrid: (desktopSnapToGrid) => set({ desktopSnapToGrid }),
      setSystemFont: (systemFont) => set({ systemFont }),
      setMonoFont: (monoFont) => set({ monoFont }),
      lockScreen: () =>
        set({
          isLocked: true,
          spotlightOpen: false,
          controlCenterOpen: false,
          calendarOpen: false,
          notificationCenterOpen: false,
          startMenuOpen: false,
          windowSwitcherOpen: false,
          cheatSheetOpen: false,
          contextMenu: null,
        }),
      unlockScreen: (code = '') => {
        const expected = get().lockPasscode;
        if (!expected || expected === code) {
          set({ isLocked: false });
          return true;
        }
        return false;
      },

      setSpotlightOpen: (open) =>
        set({
          spotlightOpen: open,
          controlCenterOpen: false,
          calendarOpen: false,
          notificationCenterOpen: false,
          startMenuOpen: false,
          windowSwitcherOpen: false,
          contextMenu: null,
        }),
      setControlCenterOpen: (open) =>
        set({
          controlCenterOpen: open,
          calendarOpen: false,
          notificationCenterOpen: false,
          startMenuOpen: false,
          contextMenu: null,
        }),
      setCalendarOpen: (open) =>
        set((s) => ({
          calendarOpen: open,
          controlCenterOpen: false,
          notificationCenterOpen: false,
          startMenuOpen: false,
          contextMenu: null,
          notifications: open
            ? s.notifications.map((n) => ({ ...n, read: true }))
            : s.notifications,
        })),
      setNotificationCenterOpen: (open) =>
        set((s) => ({
          notificationCenterOpen: open,
          controlCenterOpen: false,
          calendarOpen: false,
          startMenuOpen: false,
          contextMenu: null,
          notifications: open
            ? s.notifications.map((n) => ({ ...n, read: true }))
            : s.notifications,
        })),
      setStartMenuOpen: (open) =>
        set({
          startMenuOpen: open,
          controlCenterOpen: false,
          calendarOpen: false,
          notificationCenterOpen: false,
          contextMenu: null,
        }),
      setWindowSwitcherOpen: (open) =>
        set({
          windowSwitcherOpen: open,
          spotlightOpen: false,
          contextMenu: null,
        }),
      setCheatSheetOpen: (open) =>
        set({
          cheatSheetOpen: open,
          startMenuOpen: false,
          controlCenterOpen: false,
          contextMenu: null,
        }),
      setClipboardOpen: (open) =>
        set({
          clipboardOpen: open,
          spotlightOpen: false,
          startMenuOpen: false,
          controlCenterOpen: false,
          contextMenu: null,
        }),
      setScreenCaptureOpen: (open) =>
        set({
          screenCaptureOpen: open,
          spotlightOpen: false,
          startMenuOpen: false,
          controlCenterOpen: false,
          contextMenu: null,
        }),
      closeAllPopovers: () =>
        set({
          spotlightOpen: false,
          controlCenterOpen: false,
          calendarOpen: false,
          notificationCenterOpen: false,
          startMenuOpen: false,
          windowSwitcherOpen: false,
          clipboardOpen: false,
          contextMenu: null,
        }),

      openContextMenu: (x, y, items) => {
        const menuWidth = 232;
        const menuHeight = items.length * 35 + 20;
        const clampedX = Math.min(x, window.innerWidth - menuWidth - 12);
        const clampedY = Math.min(y, window.innerHeight - menuHeight - 68);
        set({
          contextMenu: {
            x: Math.max(8, clampedX),
            y: Math.max(8, clampedY),
            items,
          },
        });
      },
      closeContextMenu: () => set({ contextMenu: null }),

      openCryptoPrompt: (cryptoPrompt) => set({ cryptoPrompt, contextMenu: null }),
      closeCryptoPrompt: () => set({ cryptoPrompt: null }),

      openQuickLook: (quickLookPath) => set({ quickLookPath, contextMenu: null }),
      closeQuickLook: () => set({ quickLookPath: null }),

      notify: (title, message, type = 'info') => {
        const item: OsNotification = {
          id: `notif-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title,
          message,
          timestamp: Date.now(),
          type,
          read: false,
        };
        set((s) => ({
          notifications: [item, ...s.notifications].slice(0, 40),
          toasts: [...s.toasts, item].slice(-3),
        }));
        setTimeout(() => {
          get().dismissToast(item.id);
        }, 3800);
      },
      dismissToast: (id) =>
        set((s) => ({ toasts: s.toasts.filter((t) => t.id !== id) })),
      clearNotifications: () => set({ notifications: [] }),

      addNote: () => {
        const id = `note-${Date.now()}`;
        const newNote: StickyNoteItem = {
          id,
          title: '새 메모',
          content: '',
          tone: 'sand',
          todos: [],
          updatedAt: Date.now(),
        };
        set((s) => ({ notes: [newNote, ...s.notes] }));
        return id;
      },
      updateNote: (id, patch) =>
        set((s) => ({
          notes: s.notes.map((n) =>
            n.id === id ? { ...n, ...patch, updatedAt: Date.now() } : n
          ),
        })),
      deleteNote: (id) =>
        set((s) => ({ notes: s.notes.filter((n) => n.id !== id) })),

      addKanbanCard: (card) => {
        const id = `kb-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
        const next: KanbanCard = {
          ...card,
          id,
          createdAt: Date.now(),
        };
        set((s) => ({ kanbanCards: [next, ...s.kanbanCards] }));
        return id;
      },
      updateKanbanCard: (id, patch) =>
        set((s) => ({
          kanbanCards: s.kanbanCards.map((c) => (c.id === id ? { ...c, ...patch } : c)),
        })),
      moveKanbanCard: (id, column) =>
        set((s) => ({
          kanbanCards: s.kanbanCards.map((c) => (c.id === id ? { ...c, column } : c)),
        })),
      deleteKanbanCard: (id) =>
        set((s) => ({ kanbanCards: s.kanbanCards.filter((c) => c.id !== id) })),

      updateWidgets: (patch) =>
        set((s) => ({ widgets: { ...s.widgets, ...patch } })),

      recordFileVersion: (path, content) =>
        set((s) => {
          const prev = s.fileVersions[path] ?? [];
          if (prev[0] && prev[0].content === content) return s;
          const entry: FileVersionEntry = {
            id: `ver-${Date.now()}`,
            savedAt: Date.now(),
            size: new Blob([content]).size,
            content,
          };
          return {
            fileVersions: {
              ...s.fileVersions,
              [path]: [entry, ...prev].slice(0, 10),
            },
          };
        }),
      getFileVersions: (path) => get().fileVersions[path] ?? [],

      recordClipboardText: (rawText, source) => {
        const text = rawText.replace(/\r\n/g, '\n');
        if (!text.trim()) return;
        const clipped = text.length > 20_000 ? text.slice(0, 20_000) : text;
        set((s) => {
          const existing = s.clipboardHistory.find((e) => e.text === clipped);
          const now = Date.now();
          let next: ClipboardHistoryEntry[];
          if (existing) {
            const refreshed: ClipboardHistoryEntry = {
              ...existing,
              copiedAt: now,
              source: source ?? existing.source,
            };
            next = [refreshed, ...s.clipboardHistory.filter((e) => e.id !== existing.id)];
          } else {
            const entry: ClipboardHistoryEntry = {
              id: `clip-${now}-${Math.random().toString(36).slice(2, 6)}`,
              text: clipped,
              kind: classifyClipboardText(clipped),
              copiedAt: now,
              pinned: false,
              source,
            };
            next = [entry, ...s.clipboardHistory];
          }
          // Keep all pinned entries plus newest unpinned up to 50 total
          const pinned = next.filter((e) => e.pinned);
          const unpinned = next.filter((e) => !e.pinned).slice(0, Math.max(0, 50 - pinned.length));
          return { clipboardHistory: [...pinned, ...unpinned].sort((a, b) => b.copiedAt - a.copiedAt) };
        });
      },

      togglePinClipboard: (id) =>
        set((s) => ({
          clipboardHistory: s.clipboardHistory.map((e) =>
            e.id === id ? { ...e, pinned: !e.pinned } : e
          ),
        })),

      deleteClipboardEntry: (id) =>
        set((s) => ({
          clipboardHistory: s.clipboardHistory.filter((e) => e.id !== id),
        })),

      clearUnpinnedClipboard: () =>
        set((s) => ({
          clipboardHistory: s.clipboardHistory.filter((e) => e.pinned),
        })),
    }),
    {
      name: 'aether-os-system-settings-v1',
      partialize: (state) => ({
        theme: state.theme,
        accent: state.accent,
        wallpaper: state.wallpaper,
        dockSize: state.dockSize,
        glassBlur: state.glassBlur,
        soundEnabled: state.soundEnabled,
        username: state.username,
        lockPasscode: state.lockPasscode,
        shellMode: state.shellMode,
        desktopSnapToGrid: state.desktopSnapToGrid,
        systemFont: state.systemFont,
        monoFont: state.monoFont,
        notes: state.notes,
        kanbanCards: state.kanbanCards,
        widgets: state.widgets,
        fileVersions: state.fileVersions,
        clipboardHistory: state.clipboardHistory,
      }),
      merge: (persistedState, currentState) => {
        const p = (persistedState as Partial<SystemState>) || {};
        return {
          ...currentState,
          ...p,
          widgets: { ...DEFAULT_WIDGETS, ...(p.widgets || {}) },
          kanbanCards: p.kanbanCards ?? DEFAULT_KANBAN,
          fileVersions: p.fileVersions ?? {},
          clipboardHistory: Array.isArray(p.clipboardHistory) ? p.clipboardHistory : [],
        };
      },
    }
  )
);
