import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import type {
  AccentName,
  ContextMenuState,
  DockSize,
  OsNotification,
  StickyNoteItem,
  ThemeMode,
} from '../types';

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

  spotlightOpen: boolean;
  controlCenterOpen: boolean;
  calendarOpen: boolean;
  notificationCenterOpen: boolean;
  startMenuOpen: boolean;
  contextMenu: ContextMenuState | null;

  notifications: OsNotification[];
  toasts: OsNotification[];
  notes: StickyNoteItem[];

  setTheme: (theme: ThemeMode) => void;
  toggleTheme: () => void;
  setAccent: (accent: AccentName) => void;
  setWallpaper: (url: string) => void;
  setDockSize: (size: DockSize) => void;
  setGlassBlur: (enabled: boolean) => void;
  setSoundEnabled: (enabled: boolean) => void;
  setUsername: (name: string) => void;
  setLockPasscode: (code: string) => void;
  lockScreen: () => void;
  unlockScreen: (code?: string) => boolean;

  setSpotlightOpen: (open: boolean) => void;
  setControlCenterOpen: (open: boolean) => void;
  setCalendarOpen: (open: boolean) => void;
  setNotificationCenterOpen: (open: boolean) => void;
  setStartMenuOpen: (open: boolean) => void;
  closeAllPopovers: () => void;

  openContextMenu: (x: number, y: number, items: ContextMenuState['items']) => void;
  closeContextMenu: () => void;

  notify: (title: string, message: string, type?: OsNotification['type']) => void;
  dismissToast: (id: string) => void;
  clearNotifications: () => void;

  addNote: () => string;
  updateNote: (id: string, patch: Partial<StickyNoteItem>) => void;
  deleteNote: (id: string) => void;
}

const DEFAULT_NOTES: StickyNoteItem[] = [
  {
    id: 'note-welcome',
    title: '개인 웹 OS 체크리스트',
    content: '자주 쓰는 아이디어와 할 일을 이곳에 기록하세요. 브라우저 로컬 스토리지에 즉시 자동 저장됩니다.',
    tone: 'sand',
    todos: [
      { id: 't1', text: 'Ctrl + K 로 Spotlight 실행해 보기', done: true },
      { id: 't2', text: '창을 화면 좌/우 끝으로 드래그해 화면 분할하기', done: false },
      { id: 't3', text: '터미널에서 ls /Desktop 명령어 실행하기', done: false },
      { id: 't4', text: '설정에서 전체 OS ZIP 백업 테스트하기', done: false },
    ],
    updatedAt: Date.now(),
  },
  {
    id: 'note-ideas',
    title: '프로젝트 아이디어 노트',
    content: 'CodePad에서 마크다운 문서를 작성하고 실시간 프리뷰로 문서를 정리할 수 있습니다.',
    tone: 'sky',
    todos: [
      { id: 't5', text: '내 컴퓨터 이미지 드래그 앤 드롭으로 업로드', done: false },
    ],
    updatedAt: Date.now() - 3600_000,
  },
];

export const useSystemStore = create<SystemState>()(
  persist(
    (set, get) => ({
      theme: 'dark',
      accent: 'ocean',
      wallpaper: `${import.meta.env.BASE_URL}wallpapers/alpine-fjord.jpg`,
      dockSize: 'normal',
      glassBlur: true,
      soundEnabled: true,
      username: '내 워크스페이스',
      lockPasscode: '',
      isLocked: false,

      spotlightOpen: false,
      controlCenterOpen: false,
      calendarOpen: false,
      notificationCenterOpen: false,
      startMenuOpen: false,
      contextMenu: null,

      notifications: [
        {
          id: 'boot-welcome',
          title: 'AetherOS 준비 완료',
          message: 'IndexedDB 가상 파일 시스템이 마운트되었습니다.',
          timestamp: Date.now(),
          type: 'success',
          read: true,
        },
      ],
      toasts: [],
      notes: DEFAULT_NOTES,

      setTheme: (theme) => set({ theme }),
      toggleTheme: () => set((s) => ({ theme: s.theme === 'dark' ? 'light' : 'dark' })),
      setAccent: (accent) => set({ accent }),
      setWallpaper: (wallpaper) => set({ wallpaper }),
      setDockSize: (dockSize) => set({ dockSize }),
      setGlassBlur: (glassBlur) => set({ glassBlur }),
      setSoundEnabled: (soundEnabled) => set({ soundEnabled }),
      setUsername: (username) => set({ username }),
      setLockPasscode: (lockPasscode) => set({ lockPasscode }),
      lockScreen: () =>
        set({
          isLocked: true,
          spotlightOpen: false,
          controlCenterOpen: false,
          calendarOpen: false,
          notificationCenterOpen: false,
          startMenuOpen: false,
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
        set({
          calendarOpen: open,
          controlCenterOpen: false,
          notificationCenterOpen: false,
          startMenuOpen: false,
          contextMenu: null,
        }),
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
      closeAllPopovers: () =>
        set({
          spotlightOpen: false,
          controlCenterOpen: false,
          calendarOpen: false,
          notificationCenterOpen: false,
          startMenuOpen: false,
          contextMenu: null,
        }),

      openContextMenu: (x, y, items) => {
        const menuWidth = 224;
        const menuHeight = items.length * 36 + 20;
        const clampedX = Math.min(x, window.innerWidth - menuWidth - 12);
        const clampedY = Math.min(y, window.innerHeight - menuHeight - 16);
        set({
          contextMenu: {
            x: Math.max(8, clampedX),
            y: Math.max(38, clampedY),
            items,
          },
        });
      },
      closeContextMenu: () => set({ contextMenu: null }),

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
        notes: state.notes,
      }),
    }
  )
);
