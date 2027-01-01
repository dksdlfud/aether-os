import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import { APP_DEFINITIONS } from '../registry/apps';
import type {
  AppId,
  DesktopSpace,
  LayoutPresetWindowSpec,
  SnapZone,
  WindowBounds,
  WindowInstance,
  WindowPayload,
  WorkspaceLayoutPreset,
} from '../types';
import { playUiClick } from '../vfs/audioSynth';
import { useSystemStore } from './useSystemStore';

export const TOPBAR_HEIGHT = 28;
export const DOCK_RESERVE = 78;
export const MAX_SPACES = 4;

export const DEFAULT_SPACES: DesktopSpace[] = [
  { id: 'space-1', name: '데스크톱 1' },
  { id: 'space-2', name: '업무용' },
  { id: 'space-3', name: '개발용' },
];

export const BUILTIN_LAYOUT_PRESETS: WorkspaceLayoutPreset[] = [
  {
    id: 'preset-coding',
    name: '코딩 모드',
    description: 'CodePad(좌) + 가상 터미널(우) 분할 배치',
    builtIn: true,
    windows: [
      { appId: 'editor', rx: 0.005, ry: 0.01, rw: 0.61, rh: 0.98, snapZone: null },
      { appId: 'terminal', rx: 0.622, ry: 0.01, rw: 0.373, rh: 0.98, snapZone: null },
    ],
  },
  {
    id: 'preset-docs',
    name: '문서 작업 모드',
    description: '한글(rhwp)(좌) + 데이터·PDF 뷰어(우)',
    builtIn: true,
    windows: [
      { appId: 'hwp', rx: 0.005, ry: 0.01, rw: 0.57, rh: 0.98, snapZone: null },
      { appId: 'viewer', rx: 0.582, ry: 0.01, rw: 0.413, rh: 0.98, snapZone: null },
    ],
  },
  {
    id: 'preset-research',
    name: '연구 & 분석 모드',
    description: 'Python 노트북(좌) + 공학용 계산기(우)',
    builtIn: true,
    windows: [
      { appId: 'python', rx: 0.005, ry: 0.01, rw: 0.62, rh: 0.98, snapZone: null },
      { appId: 'calculator', rx: 0.632, ry: 0.01, rw: 0.363, rh: 0.98, snapZone: null },
    ],
  },
];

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

function resolveWindowSpaceId(w: WindowInstance, fallbackSpaceId: string): string {
  return w.spaceId || fallbackSpaceId;
}

function clampRestoredWindows(
  rawWindows: WindowInstance[],
  validSpaceIds: Set<string>,
  fallbackSpaceId: string
): WindowInstance[] {
  if (typeof window === 'undefined') return rawWindows;
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  return rawWindows
    .filter((w) => Boolean(APP_DEFINITIONS[w.appId]))
    .map((w) => {
      const spaceId = w.spaceId && validSpaceIds.has(w.spaceId) ? w.spaceId : fallbackSpaceId;
      if (w.snapZone) {
        return { ...w, spaceId, ...computeSnapBounds(w.snapZone) };
      }
      const maxW = Math.max(w.minWidth, vw - 16);
      const maxH = Math.max(w.minHeight, vh - TOPBAR_HEIGHT - 60);
      const width = Math.min(w.width, maxW);
      const height = Math.min(w.height, maxH);
      const x = Math.max(6, Math.min(w.x, Math.max(6, vw - width - 6)));
      const y = Math.max(TOPBAR_HEIGHT + 4, Math.min(w.y, Math.max(TOPBAR_HEIGHT + 4, vh - 120)));
      return { ...w, spaceId, x, y, width, height };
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

  // Spaces (Virtual Desktops)
  spaces: DesktopSpace[];
  activeSpaceId: string;
  spaceTransitionHint: { name: string; index: number; seq: number } | null;

  // Mission Control & Stage Manager
  missionControlOpen: boolean;
  stageManagerEnabled: boolean;

  // Saved Window Layout Presets
  layoutPresets: WorkspaceLayoutPreset[];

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

  // Spaces Actions
  switchSpace: (spaceId: string) => void;
  switchSpaceByDelta: (delta: -1 | 1) => void;
  addSpace: (name?: string) => string | null;
  renameSpace: (spaceId: string, name: string) => void;
  removeSpace: (spaceId: string) => void;
  moveWindowToSpace: (windowId: string, targetSpaceId: string) => void;

  // Mission Control & Stage Manager Actions
  setMissionControlOpen: (open: boolean) => void;
  toggleMissionControl: () => void;
  setStageManagerEnabled: (enabled: boolean) => void;
  toggleStageManager: () => void;

  // Layout Preset Actions
  saveCurrentLayoutPreset: (name: string) => WorkspaceLayoutPreset | null;
  applyLayoutPreset: (presetId: string) => void;
  deleteLayoutPreset: (presetId: string) => void;
}

let spaceHintSeq = 1;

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

      spaces: DEFAULT_SPACES,
      activeSpaceId: DEFAULT_SPACES[0].id,
      spaceTransitionHint: null,

      missionControlOpen: false,
      stageManagerEnabled: false,

      layoutPresets: BUILTIN_LAYOUT_PRESETS,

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
        const fallbackSpaceId = state.spaces[0]?.id ?? 'space-1';
        const curSpaceId = state.activeSpaceId || fallbackSpaceId;

        if (def.singleton) {
          const existing = state.windows.find((w) => w.appId === appId);
          if (existing) {
            const nextZ = state.topZ + 1;
            const wasMinimized = existing.isMinimized;
            const targetSpaceId = resolveWindowSpaceId(existing, fallbackSpaceId);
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
              activeSpaceId: targetSpaceId,
              missionControlOpen: false,
              hasInitializedSession: true,
              genieAnim,
              restoringWindowId: wasMinimized ? existing.id : state.restoringWindowId,
              windows: state.windows.map((w) =>
                w.id === existing.id
                  ? {
                      ...w,
                      spaceId: targetSpaceId,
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

        const spaceWinCount = state.windows.filter(
          (w) => resolveWindowSpaceId(w, fallbackSpaceId) === curSpaceId
        ).length;
        const cascadeOffset = (spaceWinCount % 6) * 26;
        const stageOffset = state.stageManagerEnabled ? 72 : 0;
        const baseX = Math.max(
          16 + stageOffset,
          Math.floor((vw - width) / 2) - 40 + cascadeOffset + Math.floor(stageOffset / 2)
        );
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
          spaceId: curSpaceId,
        };

        get().triggerDockBounce(appId);
        set({
          windows: [...state.windows, newWin],
          activeWindowId: id,
          topZ: nextZ,
          missionControlOpen: false,
          hasInitializedSession: true,
        });
        playUiClick(sys.soundEnabled, 'open');
        return id;
      },

      closeWindow: (id) =>
        set((s) => {
          const fallbackSpaceId = s.spaces[0]?.id ?? 'space-1';
          const remaining = s.windows.filter((w) => w.id !== id);
          const nextActive =
            s.activeWindowId === id
              ? remaining
                  .filter(
                    (w) =>
                      !w.isMinimized &&
                      resolveWindowSpaceId(w, fallbackSpaceId) === s.activeSpaceId
                  )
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
          const fallbackSpaceId = s.spaces[0]?.id ?? 'space-1';
          const targetSpaceId = resolveWindowSpaceId(target, fallbackSpaceId);
          if (
            s.activeWindowId === id &&
            !target.isMinimized &&
            s.activeSpaceId === targetSpaceId &&
            !s.missionControlOpen
          ) {
            return s;
          }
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
            activeSpaceId: targetSpaceId,
            missionControlOpen: false,
            genieAnim,
            restoringWindowId: wasMinimized ? target.id : s.restoringWindowId,
            windows: s.windows.map((w) =>
              w.id === id ? { ...w, zIndex: nextZ, isMinimized: false, spaceId: targetSpaceId } : w
            ),
          };
        }),

      cycleNextWindow: () => {
        const state = get();
        const fallbackSpaceId = state.spaces[0]?.id ?? 'space-1';
        const spaceWins = state.windows
          .filter((w) => resolveWindowSpaceId(w, fallbackSpaceId) === state.activeSpaceId)
          .sort((a, b) => b.zIndex - a.zIndex);
        if (spaceWins.length === 0) return;
        const target = spaceWins.length > 1 ? spaceWins[1] : spaceWins[0];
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
          const fallbackSpaceId = s.spaces[0]?.id ?? 'space-1';
          const updated = s.windows.map((w) =>
            w.id === id ? { ...w, isMinimized: true } : w
          );
          const nextActive =
            s.activeWindowId === id
              ? updated
                  .filter(
                    (w) =>
                      !w.isMinimized &&
                      resolveWindowSpaceId(w, fallbackSpaceId) === s.activeSpaceId
                  )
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
        set((s) => {
          const fallbackSpaceId = s.spaces[0]?.id ?? 'space-1';
          return {
            activeWindowId: null,
            windows: s.windows.map((w) =>
              resolveWindowSpaceId(w, fallbackSpaceId) === s.activeSpaceId
                ? { ...w, isMinimized: true }
                : w
            ),
          };
        }),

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
        const fallbackSpaceId = state.spaces[0]?.id ?? 'space-1';
        // Prefer windows in the current Space, otherwise fall back to any Space
        const curSpaceWins = state.windows
          .filter(
            (w) =>
              w.appId === appId && resolveWindowSpaceId(w, fallbackSpaceId) === state.activeSpaceId
          )
          .sort((a, b) => b.zIndex - a.zIndex);
        const allAppWins = state.windows
          .filter((w) => w.appId === appId)
          .sort((a, b) => b.zIndex - a.zIndex);

        const appWins = curSpaceWins.length > 0 ? curSpaceWins : allAppWins;

        if (appWins.length === 0) {
          state.openApp(appId);
          return;
        }

        const topWin = appWins[0];
        const winSpaceId = resolveWindowSpaceId(topWin, fallbackSpaceId);
        if (winSpaceId !== state.activeSpaceId) {
          state.focusWindow(topWin.id);
        } else if (topWin.isMinimized) {
          state.focusWindow(topWin.id);
        } else if (state.activeWindowId === topWin.id) {
          state.minimizeWindow(topWin.id);
        } else {
          state.focusWindow(topWin.id);
        }
      },

      // --- Spaces (Virtual Desktops) ---
      switchSpace: (spaceId) => {
        const state = get();
        const idx = state.spaces.findIndex((sp) => sp.id === spaceId);
        if (idx < 0) return;
        const targetSpace = state.spaces[idx];
        const fallbackSpaceId = state.spaces[0]?.id ?? 'space-1';
        const topWin = state.windows
          .filter(
            (w) => !w.isMinimized && resolveWindowSpaceId(w, fallbackSpaceId) === spaceId
          )
          .sort((a, b) => b.zIndex - a.zIndex)[0];

        const seq = spaceHintSeq++;
        set({
          activeSpaceId: spaceId,
          activeWindowId: topWin?.id ?? null,
          spaceTransitionHint: { name: targetSpace.name, index: idx + 1, seq },
        });
        playUiClick(useSystemStore.getState().soundEnabled, 'snap');
        setTimeout(() => {
          if (get().spaceTransitionHint?.seq === seq) {
            set({ spaceTransitionHint: null });
          }
        }, 1250);
      },

      switchSpaceByDelta: (delta) => {
        const state = get();
        if (state.spaces.length <= 1) return;
        const curIdx = Math.max(
          0,
          state.spaces.findIndex((sp) => sp.id === state.activeSpaceId)
        );
        const nextIdx = (curIdx + delta + state.spaces.length) % state.spaces.length;
        state.switchSpace(state.spaces[nextIdx].id);
      },

      addSpace: (name) => {
        const state = get();
        if (state.spaces.length >= MAX_SPACES) {
          useSystemStore
            .getState()
            .notify('Spaces 최대 개수', `가상 데스크톱은 최대 ${MAX_SPACES}개까지 생성할 수 있습니다.`, 'info');
          return null;
        }
        const num = state.spaces.length + 1;
        const id = `space-${Date.now().toString(36)}`;
        const nextSpace: DesktopSpace = {
          id,
          name: name?.trim() || (num === 4 ? '개인용' : `데스크톱 ${num}`),
        };
        set({ spaces: [...state.spaces, nextSpace] });
        return id;
      },

      renameSpace: (spaceId, name) => {
        const trimmed = name.trim();
        if (!trimmed) return;
        set((s) => ({
          spaces: s.spaces.map((sp) => (sp.id === spaceId ? { ...sp, name: trimmed } : sp)),
        }));
      },

      removeSpace: (spaceId) => {
        const state = get();
        if (state.spaces.length <= 1) return;
        const idx = state.spaces.findIndex((sp) => sp.id === spaceId);
        if (idx < 0) return;
        const remainingSpaces = state.spaces.filter((sp) => sp.id !== spaceId);
        const fallbackTarget = remainingSpaces[Math.max(0, idx - 1)].id;
        const nextActiveSpaceId =
          state.activeSpaceId === spaceId ? fallbackTarget : state.activeSpaceId;

        const migratedWindows = state.windows.map((w) =>
          w.spaceId === spaceId ? { ...w, spaceId: fallbackTarget } : w
        );
        const nextActiveWin = migratedWindows
          .filter(
            (w) =>
              !w.isMinimized &&
              resolveWindowSpaceId(w, remainingSpaces[0].id) === nextActiveSpaceId
          )
          .sort((a, b) => b.zIndex - a.zIndex)[0];

        set({
          spaces: remainingSpaces,
          activeSpaceId: nextActiveSpaceId,
          windows: migratedWindows,
          activeWindowId: nextActiveWin?.id ?? null,
        });
      },

      moveWindowToSpace: (windowId, targetSpaceId) => {
        const state = get();
        if (!state.spaces.some((sp) => sp.id === targetSpaceId)) return;
        const targetSpace = state.spaces.find((sp) => sp.id === targetSpaceId);
        const fallbackSpaceId = state.spaces[0]?.id ?? 'space-1';
        const updatedWindows = state.windows.map((w) =>
          w.id === windowId ? { ...w, spaceId: targetSpaceId } : w
        );
        const nextActiveInCurrent =
          state.activeWindowId === windowId && targetSpaceId !== state.activeSpaceId
            ? updatedWindows
                .filter(
                  (w) =>
                    !w.isMinimized &&
                    resolveWindowSpaceId(w, fallbackSpaceId) === state.activeSpaceId
                )
                .sort((a, b) => b.zIndex - a.zIndex)[0]?.id ?? null
            : state.activeWindowId;

        set({
          windows: updatedWindows,
          activeWindowId: nextActiveInCurrent,
        });
        if (targetSpace) {
          useSystemStore
            .getState()
            .notify('데스크톱 이동됨', `창을 '${targetSpace.name}' Space로 이동했습니다.`, 'info');
        }
      },

      // --- Mission Control & Stage Manager ---
      setMissionControlOpen: (open) => {
        if (open) {
          useSystemStore.getState().closeAllPopovers();
        }
        set({ missionControlOpen: open });
      },

      toggleMissionControl: () => {
        const next = !get().missionControlOpen;
        get().setMissionControlOpen(next);
      },

      setStageManagerEnabled: (enabled) => {
        set({ stageManagerEnabled: enabled });
        useSystemStore
          .getState()
          .notify(
            enabled ? 'Stage Manager 켜짐' : 'Stage Manager 꺼짐',
            enabled
              ? '활성 창에 집중하고 나머지 창을 좌측 스테이지 스트립으로 정리합니다.'
              : '모든 열린 창을 자유롭게 겹쳐서 표시합니다.',
            'info'
          );
      },

      toggleStageManager: () => {
        get().setStageManagerEnabled(!get().stageManagerEnabled);
      },

      // --- Window Layout Presets ---
      saveCurrentLayoutPreset: (name) => {
        const trimmed = name.trim();
        if (!trimmed) return null;
        const state = get();
        const fallbackSpaceId = state.spaces[0]?.id ?? 'space-1';
        const visibleWins = state.windows.filter(
          (w) =>
            !w.isMinimized &&
            resolveWindowSpaceId(w, fallbackSpaceId) === state.activeSpaceId
        );
        if (visibleWins.length === 0) {
          useSystemStore
            .getState()
            .notify('저장할 창 없음', '현재 데스크톱에 열려 있는 창을 먼저 배치해 주세요.', 'warning');
          return null;
        }

        const vw = typeof window !== 'undefined' ? window.innerWidth : 1366;
        const vh = Math.max(
          320,
          (typeof window !== 'undefined' ? window.innerHeight : 820) - TOPBAR_HEIGHT - DOCK_RESERVE
        );

        const specs: LayoutPresetWindowSpec[] = visibleWins
          .sort((a, b) => a.zIndex - b.zIndex)
          .map((w) => ({
            appId: w.appId,
            rx: Number(Math.max(0, Math.min(0.9, w.x / vw)).toFixed(4)),
            ry: Number(Math.max(0, Math.min(0.9, (w.y - TOPBAR_HEIGHT) / vh)).toFixed(4)),
            rw: Number(Math.max(0.2, Math.min(1, w.width / vw)).toFixed(4)),
            rh: Number(Math.max(0.2, Math.min(1, w.height / vh)).toFixed(4)),
            snapZone: w.snapZone,
            payload: w.payload,
            title: w.title,
          }));

        const appSummary = specs
          .map((s) => APP_DEFINITIONS[s.appId]?.shortName ?? s.appId)
          .join(' + ');

        const preset: WorkspaceLayoutPreset = {
          id: `preset-custom-${Date.now().toString(36)}`,
          name: trimmed,
          description: `${appSummary} (${specs.length}개 창)`,
          builtIn: false,
          windows: specs,
        };

        set({ layoutPresets: [...state.layoutPresets, preset] });
        useSystemStore
          .getState()
          .notify('레이아웃 프리셋 저장됨', `'${preset.name}' 배치가 저장되었습니다.`, 'success');
        return preset;
      },

      applyLayoutPreset: (presetId) => {
        const state = get();
        const preset = state.layoutPresets.find((p) => p.id === presetId);
        if (!preset || preset.windows.length === 0) return;

        const vw = typeof window !== 'undefined' ? window.innerWidth : 1366;
        const vh = Math.max(
          320,
          (typeof window !== 'undefined' ? window.innerHeight : 820) - TOPBAR_HEIGHT - DOCK_RESERVE
        );
        const fallbackSpaceId = state.spaces[0]?.id ?? 'space-1';
        const curSpaceId = state.activeSpaceId || fallbackSpaceId;

        // Tuck unrelated currently-visible windows in this Space to minimized so nothing is lost
        let workingWindows = state.windows.map((w) =>
          resolveWindowSpaceId(w, fallbackSpaceId) === curSpaceId
            ? { ...w, isMinimized: true }
            : w
        );

        let nextZ = state.topZ;
        let lastId: string | null = null;
        const usedIds = new Set<string>();

        for (const spec of preset.windows) {
          const def = APP_DEFINITIONS[spec.appId];
          if (!def) continue;

          const bounds: WindowBounds = spec.snapZone
            ? computeSnapBounds(spec.snapZone)
            : {
                x: Math.max(4, Math.round(spec.rx * vw)),
                y: Math.max(TOPBAR_HEIGHT + 4, TOPBAR_HEIGHT + Math.round(spec.ry * vh)),
                width: Math.max(def.minWidth, Math.min(vw - 8, Math.round(spec.rw * vw))),
                height: Math.max(def.minHeight, Math.min(vh, Math.round(spec.rh * vh))),
              };

          // Reuse an existing window of the same app (singleton or in current Space) if not already placed
          const reusableIdx = workingWindows.findIndex(
            (w) =>
              !usedIds.has(w.id) &&
              w.appId === spec.appId &&
              (def.singleton || resolveWindowSpaceId(w, fallbackSpaceId) === curSpaceId)
          );

          nextZ += 1;

          if (reusableIdx >= 0) {
            const existing = workingWindows[reusableIdx];
            usedIds.add(existing.id);
            lastId = existing.id;
            workingWindows = workingWindows.map((w, idx) =>
              idx === reusableIdx
                ? {
                    ...w,
                    ...bounds,
                    spaceId: curSpaceId,
                    isMinimized: false,
                    isMaximized: spec.snapZone === 'top',
                    snapZone: spec.snapZone ?? null,
                    zIndex: nextZ,
                    payload: spec.payload ?? w.payload,
                  }
                : w
            );
          } else {
            const id = `win-${spec.appId}-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
            usedIds.add(id);
            lastId = id;
            workingWindows.push({
              id,
              appId: spec.appId,
              title: spec.title ?? def.name,
              ...bounds,
              minWidth: def.minWidth,
              minHeight: def.minHeight,
              zIndex: nextZ,
              isMinimized: false,
              isMaximized: spec.snapZone === 'top',
              snapZone: spec.snapZone ?? null,
              payload: spec.payload,
              spaceId: curSpaceId,
            });
          }
        }

        // Applying a multi-window split layout works best with Stage Manager off
        const disableStageForMulti = preset.windows.length > 1 && state.stageManagerEnabled;

        set({
          windows: workingWindows,
          activeWindowId: lastId,
          topZ: nextZ,
          missionControlOpen: false,
          hasInitializedSession: true,
          ...(disableStageForMulti ? { stageManagerEnabled: false } : {}),
        });

        playUiClick(useSystemStore.getState().soundEnabled, 'open');
        useSystemStore
          .getState()
          .notify('레이아웃 적용됨', `'${preset.name}' 창 배치를 복원했습니다.`, 'success');
      },

      deleteLayoutPreset: (presetId) =>
        set((s) => ({
          layoutPresets: s.layoutPresets.filter((p) => p.id !== presetId || p.builtIn),
        })),
    }),
    {
      name: 'aether-os-windows-v2',
      partialize: (state) => ({
        windows: state.windows,
        activeWindowId: state.activeWindowId,
        topZ: state.topZ,
        hasInitializedSession: state.hasInitializedSession,
        spaces: state.spaces,
        activeSpaceId: state.activeSpaceId,
        stageManagerEnabled: state.stageManagerEnabled,
        layoutPresets: state.layoutPresets,
      }),
      onRehydrateStorage: () => (state) => {
        if (!state) return;
        const spaces =
          Array.isArray(state.spaces) && state.spaces.length > 0
            ? state.spaces.slice(0, MAX_SPACES)
            : DEFAULT_SPACES;
        const validSpaceIds = new Set(spaces.map((sp) => sp.id));
        const fallbackSpaceId = spaces[0].id;
        state.spaces = spaces;
        state.activeSpaceId = validSpaceIds.has(state.activeSpaceId)
          ? state.activeSpaceId
          : fallbackSpaceId;
        state.windows = clampRestoredWindows(state.windows, validSpaceIds, fallbackSpaceId);

        // Ensure built-in presets always exist alongside user-saved custom presets
        const existingCustom = (state.layoutPresets ?? []).filter((p) => !p.builtIn);
        state.layoutPresets = [...BUILTIN_LAYOUT_PRESETS, ...existingCustom];
      },
    }
  )
);
