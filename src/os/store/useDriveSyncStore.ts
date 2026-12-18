import { create } from 'zustand';
import { persist } from 'zustand/middleware';
import {
  downloadSyncSnapshot,
  DriveAuthExpiredError,
  ensureSyncFolder,
  fetchDriveUserEmail,
  findSyncFile,
  getSyncFileMeta,
  requestDriveAccessToken,
  revokeDriveToken,
  uploadSyncSnapshot,
} from '../sync/googleDriveSync';
import {
  buildSyncSnapshotZip,
  parseSyncSnapshotZip,
  type SyncSnapshotSettings,
} from '../vfs/db';
import { useSystemStore } from './useSystemStore';
import { useVfsStore } from './useVfsStore';

export type DriveSyncStatus =
  | 'disconnected'
  | 'connecting'
  | 'synced'
  | 'syncing'
  | 'expired'
  | 'error';

const AUTO_PUSH_DEBOUNCE_MS = 1500;
const REMOTE_POLL_INTERVAL_MS = 30_000;

let pushTimer: ReturnType<typeof setTimeout> | null = null;
let isApplyingRemote = false;
let inFlightSync = false;

function extractSettingsSnapshot(): SyncSnapshotSettings {
  const s = useSystemStore.getState();
  return {
    theme: s.theme,
    accent: s.accent,
    wallpaper: s.wallpaper,
    dockSize: s.dockSize,
    glassBlur: s.glassBlur,
    soundEnabled: s.soundEnabled,
    username: s.username,
    lockPasscode: s.lockPasscode,
    notes: s.notes,
  };
}

function getSettingsSignature(): string {
  const s = extractSettingsSnapshot();
  return JSON.stringify(s);
}

interface DriveSyncState {
  // Persisted
  clientId: string;
  autoSync: boolean;
  lastSyncedAt: number | null;
  lastRemoteModifiedTime: string | null;
  folderId: string | null;
  fileId: string | null;
  connectedEmail: string | null;

  // Runtime
  accessToken: string | null;
  tokenExpiresAt: number | null;
  status: DriveSyncStatus;
  errorMessage: string | null;
  isDirty: boolean;

  setClientId: (clientId: string) => void;
  setAutoSync: (enabled: boolean) => void;
  connect: (interactive?: boolean) => Promise<void>;
  disconnect: () => void;
  pushNow: (silent?: boolean) => Promise<void>;
  pullNow: (silent?: boolean) => Promise<void>;
  checkRemoteUpdates: () => Promise<void>;
  scheduleAutoPush: () => void;
  startSyncEngine: () => () => void;
}

const DEFAULT_GOOGLE_CLIENT_ID =
  '626035531884-3aepj882flarn1falq0ipn80jomgmhtm.apps.googleusercontent.com';

export const useDriveSyncStore = create<DriveSyncState>()(
  persist(
    (set, get) => ({
      clientId: DEFAULT_GOOGLE_CLIENT_ID,
      autoSync: true,
      lastSyncedAt: null,
      lastRemoteModifiedTime: null,
      folderId: null,
      fileId: null,
      connectedEmail: null,

      accessToken: null,
      tokenExpiresAt: null,
      status: 'disconnected',
      errorMessage: null,
      isDirty: false,

      setClientId: (clientId) => set({ clientId: clientId.trim() }),

      setAutoSync: (autoSync) => {
        set({ autoSync });
        if (autoSync && get().isDirty && get().accessToken) {
          get().scheduleAutoPush();
        }
      },

      connect: async (interactive = true) => {
        const { clientId } = get();
        if (!clientId.trim()) {
          set({
            status: 'error',
            errorMessage: 'Google OAuth 클라이언트 ID를 먼저 입력해 주세요.',
          });
          return;
        }

        set({ status: 'connecting', errorMessage: null });

        try {
          const { accessToken, expiresIn } = await requestDriveAccessToken(
            clientId,
            interactive ? 'select_account' : ''
          );
          const tokenExpiresAt = Date.now() + Math.max(60, expiresIn - 90) * 1000;

          const [email, folderId] = await Promise.all([
            fetchDriveUserEmail(accessToken),
            ensureSyncFolder(accessToken),
          ]);

          set({
            accessToken,
            tokenExpiresAt,
            folderId,
            connectedEmail: email ?? get().connectedEmail,
            status: 'syncing',
          });

          const remoteFile = await findSyncFile(accessToken, folderId);
          const { lastSyncedAt, lastRemoteModifiedTime, isDirty } = get();

          if (remoteFile) {
            set({ fileId: remoteFile.id });
            const remoteMs = Date.parse(remoteFile.modifiedTime) || 0;
            const localNeverSynced = !lastSyncedAt || !lastRemoteModifiedTime;
            const remoteIsNewer =
              remoteFile.modifiedTime !== lastRemoteModifiedTime &&
              (!lastSyncedAt || remoteMs > lastSyncedAt);

            if ((localNeverSynced && !isDirty) || (remoteIsNewer && !isDirty)) {
              await get().pullNow(false);
            } else if (isDirty) {
              await get().pushNow(false);
            } else {
              set({
                status: 'synced',
                lastRemoteModifiedTime: remoteFile.modifiedTime,
              });
              useSystemStore
                .getState()
                .notify('Google Drive 연결됨', '최신 상태와 동기화되었습니다.', 'success');
            }
          } else {
            // No snapshot in Drive yet -> upload current desktop
            await get().pushNow(false);
          }
        } catch (err) {
          if (err instanceof DriveAuthExpiredError) {
            set({ accessToken: null, tokenExpiresAt: null, status: 'expired' });
            return;
          }
          const msg = err instanceof Error ? err.message : 'Google Drive 연결에 실패했습니다.';
          set({ status: interactive ? 'error' : 'disconnected', errorMessage: interactive ? msg : null });
          if (interactive) {
            useSystemStore.getState().notify('Google Drive 연결 실패', msg, 'warning');
          }
        }
      },

      disconnect: () => {
        if (pushTimer) {
          clearTimeout(pushTimer);
          pushTimer = null;
        }
        const token = get().accessToken;
        if (token) {
          revokeDriveToken(token);
        }
        set({
          accessToken: null,
          tokenExpiresAt: null,
          status: 'disconnected',
          errorMessage: null,
          connectedEmail: null,
        });
        useSystemStore
          .getState()
          .notify('연결 해제됨', 'Google Drive 동기화가 중단되었습니다. 로컬 파일은 유지됩니다.', 'info');
      },

      pushNow: async (silent = false) => {
        const state = get();
        if (!state.accessToken) {
          if (!silent) {
            useSystemStore
              .getState()
              .notify('연결 필요', '먼저 Google Drive에 연결해 주세요.', 'warning');
          }
          return;
        }
        if (state.tokenExpiresAt && Date.now() >= state.tokenExpiresAt) {
          set({ accessToken: null, status: 'expired' });
          return;
        }
        if (inFlightSync) {
          set({ isDirty: true });
          return;
        }

        inFlightSync = true;
        set({ status: 'syncing', errorMessage: null });

        try {
          let folderId = state.folderId;
          if (!folderId) {
            folderId = await ensureSyncFolder(state.accessToken);
            set({ folderId });
          }

          let fileId = state.fileId;
          if (!fileId) {
            const existing = await findSyncFile(state.accessToken, folderId);
            fileId = existing?.id ?? null;
          }

          const nodes = useVfsStore.getState().nodes;
          const settings = extractSettingsSnapshot();
          const blob = await buildSyncSnapshotZip(nodes, settings);

          const savedMeta = await uploadSyncSnapshot(
            state.accessToken,
            folderId,
            fileId,
            blob
          );

          const now = Date.now();
          set({
            fileId: savedMeta.id,
            lastRemoteModifiedTime: savedMeta.modifiedTime,
            lastSyncedAt: now,
            status: 'synced',
            isDirty: false,
            errorMessage: null,
          });

          if (!silent) {
            useSystemStore
              .getState()
              .notify('Google Drive 저장 완료', '파일과 설정이 클라우드에 동기화되었습니다.', 'success');
          }
        } catch (err) {
          if (err instanceof DriveAuthExpiredError) {
            set({ accessToken: null, tokenExpiresAt: null, status: 'expired', isDirty: true });
          } else {
            const msg = err instanceof Error ? err.message : '업로드 중 오류가 발생했습니다.';
            set({ status: 'error', errorMessage: msg, isDirty: true });
            if (!silent) {
              useSystemStore.getState().notify('동기화 실패', msg, 'warning');
            }
          }
        } finally {
          inFlightSync = false;
        }
      },

      pullNow: async (silent = false) => {
        const state = get();
        if (!state.accessToken) return;
        if (state.tokenExpiresAt && Date.now() >= state.tokenExpiresAt) {
          set({ accessToken: null, status: 'expired' });
          return;
        }
        if (inFlightSync) return;

        inFlightSync = true;
        set({ status: 'syncing', errorMessage: null });

        try {
          let folderId = state.folderId;
          if (!folderId) {
            folderId = await ensureSyncFolder(state.accessToken);
            set({ folderId });
          }

          const remoteFile = await findSyncFile(state.accessToken, folderId);
          if (!remoteFile) {
            set({ status: 'synced' });
            if (!silent) {
              useSystemStore
                .getState()
                .notify('클라우드 백업 없음', 'Google Drive에 저장된 동기화 파일이 아직 없습니다.', 'info');
            }
            return;
          }

          const blob = await downloadSyncSnapshot(state.accessToken, remoteFile.id);
          const payload = await parseSyncSnapshotZip(blob);
          if (!payload) {
            throw new Error('동기화 스냅샷 파일 형식을 읽을 수 없습니다.');
          }

          if (pushTimer) {
            clearTimeout(pushTimer);
            pushTimer = null;
          }

          isApplyingRemote = true;
          try {
            await useVfsStore.getState().replaceAllNodes(payload.nodes);
            if (payload.settings) {
              useSystemStore.setState({
                theme: payload.settings.theme,
                accent: payload.settings.accent,
                wallpaper: payload.settings.wallpaper,
                dockSize: payload.settings.dockSize,
                glassBlur: payload.settings.glassBlur,
                soundEnabled: payload.settings.soundEnabled,
                username: payload.settings.username,
                lockPasscode: payload.settings.lockPasscode,
                notes: payload.settings.notes,
              });
            }
          } finally {
            // Release guard after microtask queue so Zustand subscribers ignore this remote update
            setTimeout(() => {
              isApplyingRemote = false;
            }, 80);
          }

          set({
            fileId: remoteFile.id,
            lastRemoteModifiedTime: remoteFile.modifiedTime,
            lastSyncedAt: Date.now(),
            status: 'synced',
            isDirty: false,
            errorMessage: null,
          });

          if (!silent) {
            useSystemStore
              .getState()
              .notify('클라우드 동기화 완료', 'Google Drive에서 최신 데스크톱 상태를 불러왔습니다.', 'success');
          }
        } catch (err) {
          if (err instanceof DriveAuthExpiredError) {
            set({ accessToken: null, tokenExpiresAt: null, status: 'expired' });
          } else {
            const msg = err instanceof Error ? err.message : '불러오기 중 오류가 발생했습니다.';
            set({ status: 'error', errorMessage: msg });
            if (!silent) {
              useSystemStore.getState().notify('불러오기 실패', msg, 'warning');
            }
          }
        } finally {
          inFlightSync = false;
        }
      },

      checkRemoteUpdates: async () => {
        const state = get();
        if (!state.accessToken || !state.autoSync || inFlightSync || state.isDirty) return;
        if (state.tokenExpiresAt && Date.now() >= state.tokenExpiresAt) {
          set({ accessToken: null, status: 'expired' });
          return;
        }

        try {
          let meta = state.fileId
            ? await getSyncFileMeta(state.accessToken, state.fileId)
            : null;

          if (!meta && state.folderId) {
            meta = await findSyncFile(state.accessToken, state.folderId);
          }
          if (!meta) return;

          if (meta.modifiedTime !== state.lastRemoteModifiedTime) {
            await get().pullNow(false);
          }
        } catch (err) {
          if (err instanceof DriveAuthExpiredError) {
            set({ accessToken: null, tokenExpiresAt: null, status: 'expired' });
          }
        }
      },

      scheduleAutoPush: () => {
        if (isApplyingRemote) return;
        set({ isDirty: true });

        const state = get();
        if (!state.autoSync || !state.accessToken) return;
        if (state.tokenExpiresAt && Date.now() >= state.tokenExpiresAt) {
          set({ accessToken: null, status: 'expired' });
          return;
        }

        if (pushTimer) clearTimeout(pushTimer);
        pushTimer = setTimeout(() => {
          pushTimer = null;
          void get().pushNow(true);
        }, AUTO_PUSH_DEBOUNCE_MS);
      },

      startSyncEngine: () => {
        let prevNodes = useVfsStore.getState().nodes;
        let prevSettingsSig = getSettingsSignature();

        const unsubVfs = useVfsStore.subscribe((state) => {
          if (!state.isReady) return;
          if (state.nodes !== prevNodes) {
            const wasEmptyBoot = Object.keys(prevNodes).length === 0;
            prevNodes = state.nodes;
            if (!wasEmptyBoot && !isApplyingRemote) {
              get().scheduleAutoPush();
            }
          }
        });

        const unsubSys = useSystemStore.subscribe(() => {
          const nextSig = getSettingsSignature();
          if (nextSig !== prevSettingsSig) {
            prevSettingsSig = nextSig;
            if (!isApplyingRemote) {
              get().scheduleAutoPush();
            }
          }
        });

        const onFocusOrVisible = () => {
          if (document.visibilityState === 'visible') {
            void get().checkRemoteUpdates();
          }
        };

        const onOnline = () => {
          const st = get();
          if (st.accessToken && st.autoSync) {
            if (st.isDirty) {
              void st.pushNow(true);
            } else {
              void st.checkRemoteUpdates();
            }
          }
        };

        window.addEventListener('focus', onFocusOrVisible);
        document.addEventListener('visibilitychange', onFocusOrVisible);
        window.addEventListener('online', onOnline);

        const pollTimer = setInterval(() => {
          if (document.visibilityState === 'visible') {
            void get().checkRemoteUpdates();
          }
        }, REMOTE_POLL_INTERVAL_MS);

        return () => {
          unsubVfs();
          unsubSys();
          window.removeEventListener('focus', onFocusOrVisible);
          document.removeEventListener('visibilitychange', onFocusOrVisible);
          window.removeEventListener('online', onOnline);
          clearInterval(pollTimer);
          if (pushTimer) {
            clearTimeout(pushTimer);
            pushTimer = null;
          }
        };
      },
    }),
    {
      name: 'aether-os-drive-sync-v1',
      partialize: (state) => ({
        clientId: state.clientId,
        autoSync: state.autoSync,
        lastSyncedAt: state.lastSyncedAt,
        lastRemoteModifiedTime: state.lastRemoteModifiedTime,
        folderId: state.folderId,
        fileId: state.fileId,
        connectedEmail: state.connectedEmail,
      }),
      merge: (persistedState, currentState) => {
        const persisted = (persistedState as Partial<DriveSyncState>) || {};
        return {
          ...currentState,
          ...persisted,
          clientId: persisted.clientId?.trim() || DEFAULT_GOOGLE_CLIENT_ID,
        };
      },
    }
  )
);
