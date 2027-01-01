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
  saveLocalSnapshot,
  type SyncSnapshotSettings,
} from '../vfs/db';
import { useSystemStore } from './useSystemStore';
import { useVfsStore } from './useVfsStore';

export type DriveSyncStatus =
  | 'disconnected'
  | 'connecting'
  | 'synced'
  | 'syncing'
  | 'conflict'
  | 'expired'
  | 'error';

export interface SyncConflictInfo {
  remoteFileId: string;
  remoteModifiedTime: string;
  remoteSize?: string;
  detectedAt: number;
}

const AUTO_PUSH_DEBOUNCE_MS = 1500;
const REMOTE_POLL_INTERVAL_MS = 30_000;
const PROACTIVE_RENEW_LEAD_MS = 3 * 60 * 1000; // Renew 3 mins before expiry

let pushTimer: ReturnType<typeof setTimeout> | null = null;
let renewTimer: ReturnType<typeof setTimeout> | null = null;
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
    kanbanCards: s.kanbanCards,
    widgets: s.widgets,
    shellMode: s.shellMode,
    desktopSnapToGrid: s.desktopSnapToGrid,
    systemFont: s.systemFont,
    monoFont: s.monoFont,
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
  conflict: SyncConflictInfo | null;

  setClientId: (clientId: string) => void;
  setAutoSync: (enabled: boolean) => void;
  connect: (interactive?: boolean) => Promise<void>;
  trySilentRenew: () => Promise<boolean>;
  disconnect: () => void;
  pushNow: (silent?: boolean, forceOverwrite?: boolean) => Promise<void>;
  pullNow: (silent?: boolean, forceOverwrite?: boolean) => Promise<void>;
  resolveConflictUseRemote: () => Promise<void>;
  resolveConflictUseLocal: () => Promise<void>;
  resolveConflictBackupThenRemote: () => Promise<void>;
  resolveConflictSmartMerge: () => Promise<void>;
  dismissConflict: () => void;
  checkRemoteUpdates: () => Promise<void>;
  scheduleAutoPush: () => void;
  startSyncEngine: () => () => void;
}

const DEFAULT_GOOGLE_CLIENT_ID =
  '626035531884-3aepj882flarn1falq0ipn80jomgmhtm.apps.googleusercontent.com';

export const useDriveSyncStore = create<DriveSyncState>()(
  persist(
    (set, get) => {
      const scheduleProactiveRenewal = (expiresAt: number) => {
        if (renewTimer) {
          clearTimeout(renewTimer);
          renewTimer = null;
        }
        const delay = Math.max(15_000, expiresAt - Date.now() - PROACTIVE_RENEW_LEAD_MS);
        renewTimer = setTimeout(() => {
          renewTimer = null;
          void get().trySilentRenew();
        }, delay);
      };

      return {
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
        conflict: null,

        setClientId: (clientId) => set({ clientId: clientId.trim() }),

        setAutoSync: (autoSync) => {
          set({ autoSync });
          if (autoSync && get().isDirty && get().accessToken && !get().conflict) {
            get().scheduleAutoPush();
          }
        },

        trySilentRenew: async () => {
          const { clientId, connectedEmail } = get();
          if (!clientId.trim() || !connectedEmail) return false;
          try {
            const { accessToken, expiresIn } = await requestDriveAccessToken(
              clientId,
              '',
              connectedEmail
            );
            const tokenExpiresAt = Date.now() + Math.max(60, expiresIn - 60) * 1000;
            set((s) => ({
              accessToken,
              tokenExpiresAt,
              status: s.conflict ? 'conflict' : 'synced',
              errorMessage: null,
            }));
            scheduleProactiveRenewal(tokenExpiresAt);
            if (get().isDirty && get().autoSync && !get().conflict) {
              get().scheduleAutoPush();
            } else {
              void get().checkRemoteUpdates();
            }
            return true;
          } catch {
            if (!get().accessToken) {
              set({ status: 'expired' });
            }
            return false;
          }
        },

        connect: async (interactive = true) => {
          const { clientId, connectedEmail } = get();
          if (!clientId.trim()) {
            set({
              status: 'error',
              errorMessage: 'Google OAuth 클라이언트 ID를 먼저 입력해 주세요.',
            });
            return;
          }

          set({ status: 'connecting', errorMessage: null });

          try {
            // If we already know connectedEmail and user clicked "재연결", use prompt: '' + hint for 0-friction fast auth!
            const promptMode =
              interactive && !connectedEmail ? 'select_account' : '';
            const { accessToken, expiresIn } = await requestDriveAccessToken(
              clientId,
              promptMode,
              connectedEmail
            );
            const tokenExpiresAt = Date.now() + Math.max(60, expiresIn - 60) * 1000;
            scheduleProactiveRenewal(tokenExpiresAt);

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
              const remoteChanged = remoteFile.modifiedTime !== lastRemoteModifiedTime;
              const remoteIsNewer =
                remoteChanged && (!lastSyncedAt || remoteMs > lastSyncedAt);

              // Conflict check: both local has unsaved changes AND remote changed since last sync
              if (isDirty && remoteChanged && lastRemoteModifiedTime !== null) {
                set({
                  status: 'conflict',
                  conflict: {
                    remoteFileId: remoteFile.id,
                    remoteModifiedTime: remoteFile.modifiedTime,
                    remoteSize: remoteFile.size,
                    detectedAt: Date.now(),
                  },
                });
                return;
              }

              if ((localNeverSynced && !isDirty) || (remoteIsNewer && !isDirty)) {
                await get().pullNow(false);
              } else if (isDirty) {
                await get().pushNow(false);
              } else {
                set({
                  status: 'synced',
                  lastRemoteModifiedTime: remoteFile.modifiedTime,
                });
                if (interactive) {
                  useSystemStore
                    .getState()
                    .notify('Google Drive 연결됨', '최신 상태와 동기화되었습니다.', 'success');
                }
              }
            } else {
              await get().pushNow(false);
            }
          } catch (err) {
            if (err instanceof DriveAuthExpiredError) {
              set({ accessToken: null, tokenExpiresAt: null, status: 'expired' });
              return;
            }
            const msg = err instanceof Error ? err.message : 'Google Drive 연결에 실패했습니다.';
            set({
              status: interactive ? 'error' : connectedEmail ? 'expired' : 'disconnected',
              errorMessage: interactive ? msg : null,
            });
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
          if (renewTimer) {
            clearTimeout(renewTimer);
            renewTimer = null;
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
            conflict: null,
          });
          useSystemStore
            .getState()
            .notify('연결 해제됨', 'Google Drive 동기화가 중단되었습니다. 로컬 파일은 유지됩니다.', 'info');
        },

        pushNow: async (silent = false, forceOverwrite = false) => {
          const state = get();
          if (!state.accessToken) {
            if (!silent) {
              useSystemStore
                .getState()
                .notify('연결 필요', '먼저 Google Drive에 연결해 주세요.', 'warning');
            }
            return;
          }
          if (state.conflict && !forceOverwrite) return;

          if (state.tokenExpiresAt && Date.now() >= state.tokenExpiresAt) {
            const renewed = await get().trySilentRenew();
            if (!renewed) {
              set({ accessToken: null, status: 'expired' });
              return;
            }
          }
          if (inFlightSync) {
            set({ isDirty: true });
            return;
          }

          inFlightSync = true;
          set({ status: 'syncing', errorMessage: null });

          try {
            const token = get().accessToken!;
            let folderId = get().folderId;
            if (!folderId) {
              folderId = await ensureSyncFolder(token);
              set({ folderId });
            }

            const remoteMeta = await findSyncFile(token, folderId);
            // Pre-push conflict check unless user explicitly chose forceOverwrite
            if (
              !forceOverwrite &&
              remoteMeta &&
              state.lastRemoteModifiedTime &&
              remoteMeta.modifiedTime !== state.lastRemoteModifiedTime
            ) {
              set({
                fileId: remoteMeta.id,
                status: 'conflict',
                conflict: {
                  remoteFileId: remoteMeta.id,
                  remoteModifiedTime: remoteMeta.modifiedTime,
                  remoteSize: remoteMeta.size,
                  detectedAt: Date.now(),
                },
              });
              return;
            }

            const fileId = remoteMeta?.id ?? state.fileId;
            const nodes = useVfsStore.getState().nodes;
            const settings = extractSettingsSnapshot();
            const blob = await buildSyncSnapshotZip(nodes, settings);

            const savedMeta = await uploadSyncSnapshot(
              token,
              folderId,
              fileId,
              blob
            );

            set({
              fileId: savedMeta.id,
              lastRemoteModifiedTime: savedMeta.modifiedTime,
              lastSyncedAt: Date.now(),
              status: 'synced',
              isDirty: false,
              conflict: null,
              errorMessage: null,
            });

            if (!silent) {
              useSystemStore
                .getState()
                .notify('Google Drive 저장 완료', '파일·노트·칸반·위젯 설정이 클라우드에 동기화되었습니다.', 'success');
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

        pullNow: async (silent = false, forceOverwrite = false) => {
          const state = get();
          if (!state.accessToken) return;
          if (state.conflict && !forceOverwrite) return;

          if (state.tokenExpiresAt && Date.now() >= state.tokenExpiresAt) {
            const renewed = await get().trySilentRenew();
            if (!renewed) {
              set({ accessToken: null, status: 'expired' });
              return;
            }
          }
          if (inFlightSync) return;

          inFlightSync = true;
          set({ status: 'syncing', errorMessage: null });

          try {
            const token = get().accessToken!;
            let folderId = get().folderId;
            if (!folderId) {
              folderId = await ensureSyncFolder(token);
              set({ folderId });
            }

            const remoteFile = await findSyncFile(token, folderId);
            if (!remoteFile) {
              set({ status: 'synced', conflict: null });
              if (!silent) {
                useSystemStore
                  .getState()
                  .notify('클라우드 백업 없음', 'Google Drive에 저장된 동기화 파일이 아직 없습니다.', 'info');
              }
              return;
            }

            const blob = await downloadSyncSnapshot(token, remoteFile.id);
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
              const prevLocalNodes = useVfsStore.getState().nodes;
              if (Object.values(prevLocalNodes).some((n) => n.type === 'file')) {
                await saveLocalSnapshot(
                  prevLocalNodes,
                  'Drive 불러오기 전 자동 스냅샷',
                  'pre-sync-pull'
                ).catch(() => {});
              }
              await useVfsStore.getState().replaceAllNodes(payload.nodes);
              if (payload.settings) {
                const curSys = useSystemStore.getState();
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
                  kanbanCards: payload.settings.kanbanCards ?? curSys.kanbanCards,
                  widgets: payload.settings.widgets ?? curSys.widgets,
                  shellMode: payload.settings.shellMode ?? curSys.shellMode,
                  desktopSnapToGrid:
                    payload.settings.desktopSnapToGrid ?? curSys.desktopSnapToGrid,
                  systemFont: payload.settings.systemFont ?? curSys.systemFont,
                  monoFont: payload.settings.monoFont ?? curSys.monoFont,
                });
              }
            } finally {
              setTimeout(() => {
                isApplyingRemote = false;
              }, 90);
            }

            set({
              fileId: remoteFile.id,
              lastRemoteModifiedTime: remoteFile.modifiedTime,
              lastSyncedAt: Date.now(),
              status: 'synced',
              isDirty: false,
              conflict: null,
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

        resolveConflictUseRemote: async () => {
          set({ conflict: null });
          await get().pullNow(false, true);
        },

        resolveConflictUseLocal: async () => {
          set({ conflict: null });
          await get().pushNow(false, true);
        },

        resolveConflictBackupThenRemote: async () => {
          await useVfsStore.getState().exportFullBackupZip();
          set({ conflict: null });
          await get().pullNow(false, true);
        },

        resolveConflictSmartMerge: async () => {
          const state = get();
          if (!state.accessToken) return;
          if (inFlightSync) return;

          inFlightSync = true;
          set({ status: 'syncing', errorMessage: null });

          try {
            const token = state.accessToken;
            let folderId = state.folderId;
            if (!folderId) {
              folderId = await ensureSyncFolder(token);
              set({ folderId });
            }

            const remoteFile = state.conflict?.remoteFileId
              ? { id: state.conflict.remoteFileId }
              : await findSyncFile(token, folderId);

            if (!remoteFile) {
              inFlightSync = false;
              set({ conflict: null });
              await get().pushNow(false, true);
              return;
            }

            const localNodes = useVfsStore.getState().nodes;
            await saveLocalSnapshot(localNodes, '충돌 병합 전 자동 스냅샷', 'pre-merge').catch(() => {});

            const blob = await downloadSyncSnapshot(token, remoteFile.id);
            const remotePayload = await parseSyncSnapshotZip(blob);
            if (!remotePayload) {
              throw new Error('원격 동기화 파일을 읽을 수 없습니다.');
            }

            // Merge per path keeping the node with the newer updatedAt timestamp
            const merged = { ...remotePayload.nodes };
            for (const [path, localNode] of Object.entries(localNodes)) {
              const remoteNode = merged[path];
              if (!remoteNode || localNode.updatedAt >= remoteNode.updatedAt) {
                merged[path] = localNode;
              }
            }

            isApplyingRemote = true;
            try {
              await useVfsStore.getState().replaceAllNodes(merged);
            } finally {
              setTimeout(() => {
                isApplyingRemote = false;
              }, 90);
            }

            inFlightSync = false;
            set({ conflict: null });
            await get().pushNow(false, true);

            const fileCount = Object.values(merged).filter((n) => n.type === 'file').length;
            useSystemStore
              .getState()
              .notify(
                '스마트 병합 완료',
                `로컬과 클라우드의 최신 파일을 병합해 동기화했습니다 (총 ${fileCount}개 파일).`,
                'success'
              );
          } catch (err) {
            inFlightSync = false;
            const msg = err instanceof Error ? err.message : '충돌 병합 중 오류가 발생했습니다.';
            set({ status: 'error', errorMessage: msg });
            useSystemStore.getState().notify('병합 실패', msg, 'warning');
          }
        },

        dismissConflict: () => {
          set({ conflict: null, status: 'synced' });
        },

        checkRemoteUpdates: async () => {
          const state = get();
          if (!state.accessToken || !state.autoSync || inFlightSync || state.conflict) return;
          if (state.tokenExpiresAt && Date.now() >= state.tokenExpiresAt) {
            const renewed = await get().trySilentRenew();
            if (!renewed) {
              set({ accessToken: null, status: 'expired' });
              return;
            }
          }

          try {
            const token = get().accessToken!;
            let meta = state.fileId
              ? await getSyncFileMeta(token, state.fileId)
              : null;

            if (!meta && state.folderId) {
              meta = await findSyncFile(token, state.folderId);
            }
            if (!meta) return;

            if (meta.modifiedTime !== state.lastRemoteModifiedTime) {
              if (state.isDirty && state.lastRemoteModifiedTime !== null) {
                set({
                  status: 'conflict',
                  conflict: {
                    remoteFileId: meta.id,
                    remoteModifiedTime: meta.modifiedTime,
                    remoteSize: meta.size,
                    detectedAt: Date.now(),
                  },
                });
                return;
              }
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
          if (!state.autoSync || !state.accessToken || state.conflict) return;
          if (state.tokenExpiresAt && Date.now() >= state.tokenExpiresAt) {
            void get().trySilentRenew();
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

          // If previously connected in another session, show quick 1-click reconnect badge & try silent renew on first gesture
          if (get().connectedEmail && !get().accessToken) {
            set({ status: 'expired' });
          }

          let attemptedGestureRenew = false;
          const onFirstUserGesture = () => {
            if (attemptedGestureRenew) return;
            const st = get();
            if (st.connectedEmail && !st.accessToken && st.autoSync) {
              attemptedGestureRenew = true;
              void st.trySilentRenew();
            }
          };

          window.addEventListener('pointerdown', onFirstUserGesture, { once: true });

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
            if (st.accessToken && st.autoSync && !st.conflict) {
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
            window.removeEventListener('pointerdown', onFirstUserGesture);
            window.removeEventListener('focus', onFocusOrVisible);
            document.removeEventListener('visibilitychange', onFocusOrVisible);
            window.removeEventListener('online', onOnline);
            clearInterval(pollTimer);
            if (pushTimer) {
              clearTimeout(pushTimer);
              pushTimer = null;
            }
            if (renewTimer) {
              clearTimeout(renewTimer);
              renewTimer = null;
            }
          };
        },
      };
    },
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
