import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { APP_DEFINITIONS } from '../registry/apps';
import type { AppId, SnapZone, WindowBounds, WindowInstance, WindowPayload } from '../types';
import { playUiClick } from '../vfs/audioSynth';
import { useSystemStore } from './useSystemStore';

export const TOPBAR_HEIGHT = 28;
export const DOCK_RESERVE = 78;

export interface GenieAnimation {
  id: number;
  windowId: string;
  appId: AppId;
  title: string;
  direction: 'minimize' | 'restore';
  windowRect: { x: number; y: number; width: number; height: number };
  dockRect: { x: number; y: number; width: number; height: number };
  theme: 'dark' | 'light';
}

function findDockIconRect(appId: AppId): { x: number; y: number; width: number; height: number } {
  if (typeof document !== 'undefined') {
    const el = document.querySelector(`[data-dock-app="${appId}"]`) as HTMLElement | null;
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) {
        return { x: r.left, y: r.top, width: r.width, height: r.height };
      }
    }
  }
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 800;
  return { x: vw / 2 - 24, y: vh - 60, width: 48, height: 48 };
}

export function computeSnapBounds(zone: Exclude<SnapZone, null>): WindowBounds {
  const vw = typeof window !== 'undefined' ? window.innerWidth : 1280;
  const vh = (typeof window !== 'undefined' ? window.innerHeight : 800) - TOPBAR_HEIGHT - DOCK_RESERVE;
  const top = TOPBAR_HEIGHT + 6;
  const availH = Math.max(320, vh - 10);
  const halfW = Math.floor((vw - 18) / 2);
  const halfH = Math.floor((availH - 6) / 2);

  switch (zone) {
    case 'top':
      return { x: 4, y: TOPBAR_HEIGHT + 2, width: vw - 8, height: vh + 6 };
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
      const maxH = Math.max(w.minHeight, vh - TOPBAR_HEIGHT - 60);
      const width = Math.min(w.width, maxW);
      const height = Math.min(w.height, maxH);
      const x = Math.max(6, Math.min(w.x, Math.max(6, vw - width - 6)));
      const y = Math.max(TOPBAR_HEIGHT + 4, Math.min(w.y, Math.max(TOPBAR_HEIGHT + 4, vh - 120)));
      return { ...w, x, y, width, height };
    });
}

let genieSeq = 1;

interface WindowState {
  windows: WindowInstance[];
  activeWindowId: string | null;
  topZ: number;
  activeSnapPreview: SnapZone;
  hasInitializedSession: boolean;
  genieAnim: GenieAnimation | null;
  restoringWindowId: string | null;
  bouncingAppId: AppId | null;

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
  clearGenieAnim: (animId: number) => void;
  triggerDockBounce: (appId: AppId) => void;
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
      genieAnim: null,
      restoringWindowId: null,
      bouncingAppId: null,

      markSessionInitialized: () => set({ hasInitializedSession: true }),

      clearGenieAnim: (animId) =>
        set((s) =>
          s.genieAnim?.id === animId ? { genieAnim: null, restoringWindowId: null } : s
        ),

      triggerDockBounce: (appId) => {
        set({ bouncingAppId: appId });
        setTimeout(() => {
          if (get().bouncingAppId === appId) {
            set({ bouncingAppId: null });
          }
        }, 720);
      },

      openApp: (appId, payload, customTitle) => {
        const def = APP_DEFINITIONS[appId];
        const sys = useSystemStore.getState();
        const state = get();

        if (def.singleton) {
          const existing = state.windows.find((w) => w.appId === appId);
          if (existing) {
            const nextZ = state.topZ + 1;
            const wasMinimized = existing.isMinimized;
            const genieAnim: GenieAnimation | null = wasMinimized
              ? {
                  id: genieSeq++,
                  windowId: existing.id,
                  appId: existing.appId,
                  title: customTitle ?? existing.title,
                  direction: 'restore',
                  windowRect: {
                    x: existing.x,
                    y: existing.y,
                    width: existing.width,
                    height: existing.height,
                  },
                  dockRect: findDockIconRect(existing.appId),
                  theme: sys.theme,
                }
              : state.genieAnim;

            set({
              topZ: nextZ,
              activeWindowId: existing.id,
              hasInitializedSession: true,
              genieAnim,
              restoringWindowId: wasMinimized ? existing.id : state.restoringWindowId,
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
            playUiClick(sys.soundEnabled, 'open');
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
        const baseX = Math.max(16, Math.floor((vw - width) / 2) - 40 + cascadeOffset);
        const baseY = Math.max(
          TOPBAR_HEIGHT + 16,
          Math.floor((vh - DOCK_RESERVE - height) / 2) + cascadeOffset
        );

        const id = `win-${appId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        const nextZ = state.topZ + 1;

        const newWin: WindowInstance = {
          id,
          appId,
          title: customTitle ?? def.name,
          x: Math.min(baseX, Math.max(12, vw - width - 12)),
          y: Math.min(baseY, Math.max(TOPBAR_HEIGHT + 10, vh - DOCK_RESERVE - height)),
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

        get().triggerDockBounce(appId);
        set({
          windows: [...state.windows, newWin],
          activeWindowId: id,
          topZ: nextZ,
          hasInitializedSession: true,
        });
        playUiClick(sys.soundEnabled, 'open');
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
          const wasMinimized = target.isMinimized;
          const genieAnim: GenieAnimation | null = wasMinimized
            ? {
                id: genieSeq++,
                windowId: target.id,
                appId: target.appId,
                title: target.title,
                direction: 'restore',
                windowRect: {
                  x: target.x,
                  y: target.y,
                  width: target.width,
                  height: target.height,
                },
                dockRect: findDockIconRect(target.appId),
                theme: useSystemStore.getState().theme,
              }
            : s.genieAnim;

          return {
            topZ: nextZ,
            activeWindowId: id,
            genieAnim,
            restoringWindowId: wasMinimized ? target.id : s.restoringWindowId,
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

      minimizeWindow: (id) => {
        const state = get();
        const target = state.windows.find((w) => w.id === id);
        if (!target || target.isMinimized) return;

        const genieAnim: GenieAnimation = {
          id: genieSeq++,
          windowId: target.id,
          appId: target.appId,
          title: target.title,
          direction: 'minimize',
          windowRect: {
            x: target.x,
            y: target.y,
            width: target.width,
            height: target.height,
          },
          dockRect: findDockIconRect(target.appId),
          theme: useSystemStore.getState().theme,
        };

        playUiClick(useSystemStore.getState().soundEnabled, 'snap');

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
          return {
            windows: updated,
            activeWindowId: nextActive,
            genieAnim,
            restoringWindowId: null,
          };
        });
      },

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
                y: TOPBAR_HEIGHT + 36,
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
              restoreBounds: w.restoreBounds ?? {
                x: w.x,
                y: w.y,
                width: w.width,
                height: w.height,
              },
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
        if (!zone) {
          set({ activeSnapPreview: null });
          return;
        }
        const soundOn = useSystemStore.getState().soundEnabled;
        playUiClick(soundOn, 'snap');
        const snapBounds = computeSnapBounds(zone);
        set((s) => ({
          activeSnapPreview: null,
          windows: s.windows.map((w) => {
            if (w.id !== id) return w;
            return {
              ...w,
              restoreBounds: w.restoreBounds ?? {
                x: w.x,
                y: w.y,
                width: w.width,
                height: w.height,
              },
              ...snapBounds,
              isMaximized: zone === 'top',
              snapZone: zone,
            };
          }),
        }));
      },

      unsnapWindowOnDrag: (id, cursorX, cursorY) => {
        const win = get().windows.find((w) => w.id === id);
        if (!win || (!win.isMaximized && !win.snapZone)) return null;
        const targetW = win.restoreBounds?.width ?? APP_DEFINITIONS[win.appId].defaultWidth;
        const targetH = win.restoreBounds?.height ?? APP_DEFINITIONS[win.appId].defaultHeight;
        const newX = Math.max(8, Math.round(cursorX - targetW / 2));
        const newY = Math.max(TOPBAR_HEIGHT + 4, Math.round(cursorY - 18));
        const nextBounds: WindowBounds = { x: newX, y: newY, width: targetW, height: targetH };
        set((s) => ({
          windows: s.windows.map((w) =>
            w.id === id
              ? { ...w, ...nextBounds, isMaximized: false, snapZone: null, restoreBounds: undefined }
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
      name: 'aether-os-windows-v2',
      partialize: (state) => ({
        windows: state.windows,
        activeWindowId: state.activeWindowId,
        topZ: state.topZ,
        hasInitializedSession: state.hasInitializedSession,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        state.windows = clampRestoredWindows(state.windows);
      },
    }
  )
);
