import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { APP_DEFINITIONS } from '../registry/apps';
import type { AppId, SnapZone, WindowBounds, WindowInstance, WindowPayload } from '../types';
import { playUiClick } from '../vfs/audioSynth';
import { useSystemStore } from './useSystemStore';

const TOPBAR_HEIGHT = 34;
const DOCK_RESERVE = 78;

export function computeSnapBounds(zone: Exclude<SnapZone, null>): WindowBounds {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = (typeof window !== 'undefined' ? window.innerHeight : 800) - TOPBAR_HEIGHT - DOCK_RESERVE;
  const top = TOPBAR_HEIGHT + 6;
  const availH = Math.max(320, vh - 8);
  const halfW = Math.floor((vw - 18) / 2);
  const halfH = Math.floor((availH - 6) / 2);

  switch (zone) {
    case 'top':
      return { x: 6, y: top, width: vw - 12, height: availH };
    case 'left':
      return { x: 6, y: top, width: halfW, height: availH };
    case 'right':
      return { x: 12 + halfW, y: top, width: halfW, height: availH };
    case 'tl':
      return { x: 6, y: top, width: halfW, height: halfH };
    case 'tr':
      return { x: 12 + halfW, y: top, width: halfW, height: halfH };
    case 'bl':
      return { x: 6, y: top + halfH + 6, width: halfW, height: halfH };
    case 'br':
      return { x: 12 + halfW, y: top + halfH + 6, width: halfW, height: halfH };
  }
}

function clampRestoredWindows(rawWindows: WindowInstance[]): WindowInstance[] {
  if (typeof window === 'undefined') return rawWindows;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return rawWindows
    .filter((w) => Boolean(APP_DEFINITIONS[w.appId]))
    .map((w) => {
      if (w.snapZone) {
        return { ...w, ...computeSnapBounds(w.snapZone) };
      }
      const maxW = Math.max(w.minWidth, vw - 16);
      const maxH = Math.max(w.minHeight, vh - TOPBAR_HEIGHT - 44);
      const width = Math.min(w.width, maxW);
      const height = Math.min(w.height, maxH);
      const x = Math.max(6, Math.min(w.x, Math.max(6, vw - width - 6)));
      const y = Math.max(TOPBAR_HEIGHT + 4, Math.min(w.y, Math.max(TOPBAR_HEIGHT + 4, vh - 120)));
      return { ...w, x, y, width, height };
    });
}

interface WindowState {
  windows: WindowInstance[];
  activeWindowId: string | null;
  topZ: number;
  activeSnapPreview: SnapZone;
  hasInitializedSession: boolean;

  openApp: (appId: AppId, payload?: WindowPayload, customTitle?: string) => string;
  closeWindow: (id: string) => void;
  closeActiveWindow: () => void;
  focusWindow: (id: string) => void;
  cycleNextWindow: () => void;
  minimizeWindow: (id: string) => void;
  minimizeAllWindows: () => void;
  toggleMaximize: (id: string) => void;
  updateWindowBounds: (id: string, bounds: Partial<WindowBounds>) => void;
  updateWindowTitle: (id: string, title: string) => void;
  snapWindow: (id: string, zone: SnapZone) => void;
  unsnapWindowOnDrag: (id: string, cursorX: number, cursorY: number) => WindowBounds | null;
  setActiveSnapPreview: (zone: SnapZone) => void;
  handleDockClick: (appId: AppId) => void;
  markSessionInitialized: () => void;
}

export const useWindowStore = create<WindowState>()(
  persist(
    (set, get) => ({
      windows: [],
      activeWindowId: null,
      topZ: 20,
      activeSnapPreview: null,
      hasInitializedSession: false,

      markSessionInitialized: () => set({ hasInitializedSession: true }),

      openApp: (appId, payload, customTitle) => {
        const def = APP_DEFINITIONS[appId];
        const soundOn = useSystemStore.getState().soundEnabled;
        const state = get();

        if (def.singleton) {
          const existing = state.windows.find((w) => w.appId === appId);
          if (existing) {
            const nextZ = state.topZ + 1;
            set({
              topZ: nextZ,
              activeWindowId: existing.id,
              hasInitializedSession: true,
              windows: state.windows.map((w) =>
                w.id === existing.id
                  ? {
                      ...w,
                      isMinimized: false,
                      zIndex: nextZ,
                      payload: payload ?? w.payload,
                      title: customTitle ?? w.title,
                    }
                  : w
              ),
            });
            playUiClick(soundOn, 'open');
            return existing.id;
          }
        }

        const vw = typeof window !== 'undefined' ? window.innerWidth : 1366;
        const vh = typeof window !== 'undefined' ? window.innerHeight : 820;
        const maxW = Math.max(def.minWidth, vw - 36);
        const maxH = Math.max(def.minHeight, vh - TOPBAR_HEIGHT - DOCK_RESERVE - 24);
        const width = Math.min(def.defaultWidth, maxW);
        const height = Math.min(def.defaultHeight, maxH);

        const cascadeOffset = (state.windows.length % 6) * 26;
        const baseX = Math.max(16, Math.floor((vw - width) / 2) - 60 + cascadeOffset);
        const baseY = Math.max(
          TOPBAR_HEIGHT + 12,
          Math.floor((vh - DOCK_RESERVE - height) / 2) - 20 + cascadeOffset
        );

        const id = `win-${appId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const nextZ = state.topZ + 1;

        const newWin: WindowInstance = {
          id,
          appId,
          title: customTitle ?? def.name,
          x: Math.min(baseX, Math.max(12, vw - width - 12)),
          y: Math.min(baseY, Math.max(TOPBAR_HEIGHT + 8, vh - DOCK_RESERVE - height)),
          width,
          height,
          minWidth: def.minWidth,
          minHeight: def.minHeight,
          zIndex: nextZ,
          isMinimized: false,
          isMaximized: false,
          snapZone: null,
          payload,
        };

        set({
          windows: [...state.windows, newWin],
          activeWindowId: id,
          topZ: nextZ,
          hasInitializedSession: true,
        });
        playUiClick(soundOn, 'open');
        return id;
      },

      closeWindow: (id) =>
        set((s) => {
          const remaining = s.windows.filter((w) => w.id !== id);
          const nextActive =
            s.activeWindowId === id
              ? remaining
                  .filter((w) => !w.isMinimized)
                  .sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null
              : s.activeWindowId;
          return { windows: remaining, activeWindowId: nextActive };
        }),

      closeActiveWindow: () => {
        const activeId = get().activeWindowId;
        if (activeId) {
          get().closeWindow(activeId);
        }
      },

      focusWindow: (id) =>
        set((s) => {
          const target = s.windows.find((w) => w.id === id);
          if (!target) return s;
          if (s.activeWindowId === id && !target.isMinimized) return s;
          const nextZ = s.topZ + 1;
          return {
            topZ: nextZ,
            activeWindowId: id,
            windows: s.windows.map((w) =>
              w.id === id ? { ...w, zIndex: nextZ, isMinimized: false } : w
            ),
          };
        }),

      cycleNextWindow: () => {
        const state = get();
        if (state.windows.length === 0) return;
        const ordered = [...state.windows].sort((a, b) => b.zIndex - a.zIndex);
        const target = ordered.length > 1 ? ordered[1] : ordered[0];
        state.focusWindow(target.id);
      },

      minimizeWindow: (id) =>
        set((s) => {
          const updated = s.windows.map((w) =>
            w.id === id ? { ...w, isMinimized: true } : w
          );
          const nextActive =
            s.activeWindowId === id
              ? updated
                  .filter((w) => !w.isMinimized)
                  .sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null
              : s.activeWindowId;
          return { windows: updated, activeWindowId: nextActive };
        }),

      minimizeAllWindows: () =>
        set((s) => ({
          activeWindowId: null,
          windows: s.windows.map((w) => ({ ...w, isMinimized: true })),
        })),

      toggleMaximize: (id) => {
        const soundOn = useSystemStore.getState().soundEnabled;
        playUiClick(soundOn, 'snap');
        set((s) => ({
          windows: s.windows.map((w) => {
            if (w.id !== id) return w;
            if (w.isMaximized || w.snapZone === 'top') {
              const restore = w.restoreBounds ?? {
                x: 100,
                y: 72,
                width: APP_DEFINITIONS[w.appId].defaultWidth,
                height: APP_DEFINITIONS[w.appId].defaultHeight,
              };
              return {
                ...w,
                ...restore,
                isMaximized: false,
                snapZone: null,
                restoreBounds: undefined,
              };
            }
            const maxBounds = computeSnapBounds('top');
            return {
              ...w,
              restoreBounds: { x: w.x, y: w.y, width: w.width, height: w.height },
              ...maxBounds,
              isMaximized: true,
              snapZone: 'top',
            };
          }),
        }));
      },

      updateWindowBounds: (id, bounds) =>
        set((s) => ({
          windows: s.windows.map((w) => (w.id === id ? { ...w, ...bounds } : w)),
        })),

      updateWindowTitle: (id, title) =>
        set((s) => ({
          windows: s.windows.map((w) => (w.id === id ? { ...w, title } : w)),
        })),

      snapWindow: (id, zone) => {
        if (!zone) return;
        const soundOn = useSystemStore.getState().soundEnabled;
        playUiClick(soundOn, 'snap');
        const targetBounds = computeSnapBounds(zone);
        set((s) => ({
          activeSnapPreview: null,
          windows: s.windows.map((w) => {
            if (w.id !== id) return w;
            const restoreBounds =
              w.restoreBounds ?? ({ x: w.x, y: w.y, width: w.width, height: w.height } as WindowBounds);
            return {
              ...w,
              restoreBounds,
              ...targetBounds,
              snapZone: zone,
              isMaximized: zone === 'top',
            };
          }),
        }));
      },

      unsnapWindowOnDrag: (id, cursorX, cursorY) => {
        const win = get().windows.find((w) => w.id === id);
        if (!win || (!win.isMaximized && !win.snapZone)) return null;
        const restoreW = win.restoreBounds?.width ?? APP_DEFINITIONS[win.appId].defaultWidth;
        const restoreH = win.restoreBounds?.height ?? APP_DEFINITIONS[win.appId].defaultHeight;
        const ratio = Math.min(0.85, Math.max(0.15, (cursorX - win.x) / Math.max(1, win.width)));
        const newX = Math.max(8, Math.round(cursorX - restoreW * ratio));
        const newY = Math.max(TOPBAR_HEIGHT + 4, Math.round(cursorY - 18));
        const nextBounds: WindowBounds = {
          x: newX,
          y: newY,
          width: restoreW,
          height: restoreH,
        };
        set((s) => ({
          windows: s.windows.map((w) =>
            w.id === id
              ? {
                  ...w,
                  ...nextBounds,
                  isMaximized: false,
                  snapZone: null,
                  restoreBounds: undefined,
                }
              : w
          ),
        }));
        return nextBounds;
      },

      setActiveSnapPreview: (zone) => set({ activeSnapPreview: zone }),

      handleDockClick: (appId) => {
        const state = get();
        const appWins = state.windows
          .filter((w) => w.appId === appId)
          .sort((a, b) => b.zIndex - a.zIndex);

        if (appWins.length === 0) {
          state.openApp(appId);
          return;
        }

        const topWin = appWins[0];
        if (topWin.isMinimized) {
          state.focusWindow(topWin.id);
        } else if (state.activeWindowId === topWin.id) {
          state.minimizeWindow(topWin.id);
        } else {
          state.focusWindow(topWin.id);
        }
      },
    }),
    {
      name: 'aether-os-window-session-v1',
      partialize: (state) => ({
        windows: state.windows,
        activeWindowId: state.activeWindowId,
        topZ: state.topZ,
        hasInitializedSession: state.hasInitializedSession,
      }),
      merge: (persistedState, currentState) => {
        const p = (persistedState as Partial<WindowState>) || {};
        const clamped = p.windows ? clampRestoredWindows(p.windows) : [];
        return {
          ...currentState,
          ...p,
          windows: clamped,
          activeSnapPreview: null,
        };
      },
    }
  )
);
