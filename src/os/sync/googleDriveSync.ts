/**
 * Zero-backend Google Drive REST API v3 + Google Identity Services (GIS) client.
 * Uses only the narrow `drive.file` scope so AetherOS can only read/write
 * files and folders it creates itself (`AetherOS/aether-os-sync.zip`).
 */

const GIS_SCRIPT_URL = 'https://accounts.google.com/gsi/client';
const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const SYNC_FOLDER_NAME = 'AetherOS';
const SYNC_FILE_NAME = 'aether-os-sync.zip';

interface GisTokenResponse {
  access_token?: string;
  expires_in?: number;
  error?: string;
  error_description?: string;
}

interface GisTokenClient {
  requestAccessToken: (overrideConfig?: {
    prompt?: '' | 'none' | 'consent' | 'select_account';
    hint?: string;
  }) => void;
}

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            hint?: string;
            callback: (resp: GisTokenResponse) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => GisTokenClient;
          revoke?: (token: string, done?: () => void) => void;
        };
      };
    };
  }
}

export class DriveAuthExpiredError extends Error {
  constructor(message = 'Google Drive 인증 토큰이 만료되었습니다.') {
    super(message);
    this.name = 'DriveAuthExpiredError';
  }
}

let gisLoadPromise: Promise<void> | null = null;

export function loadGisScript(): Promise<void> {
  if (typeof window === 'undefined') return Promise.reject(new Error('Browser only'));
  if (window.google?.accounts?.oauth2) return Promise.resolve();
  if (gisLoadPromise) return gisLoadPromise;

  gisLoadPromise = new Promise<void>((resolve, reject) => {
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${GIS_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Google 로그인 스크립트를 불러오지 못했습니다.')), {
        once: true,
      });
      return;
    }

    const script = document.createElement('script');
    script.src = GIS_SCRIPT_URL;
    script.async = true;
    script.defer = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gisLoadPromise = null;
      reject(new Error('Google 로그인 스크립트를 불러오지 못했습니다. 네트워크 연결을 확인하세요.'));
    };
    document.head.appendChild(script);
  });

  return gisLoadPromise;
}

export async function requestDriveAccessToken(
  clientId: string,
  prompt: '' | 'none' | 'consent' | 'select_account' = '',
  loginHint?: string | null
): Promise<{ accessToken: string; expiresIn: number }> {
  const trimmed = clientId.trim();
  if (!trimmed) {
    throw new Error('Google OAuth 클라이언트 ID를 먼저 입력해 주세요.');
  }
  await loadGisScript();

  const oauth2 = window.google?.accounts?.oauth2;
  if (!oauth2) {
    throw new Error('Google OAuth 클라이언트를 초기화할 수 없습니다.');
  }

  return new Promise((resolve, reject) => {
    let settled = false;
    const isSilent = prompt === '' || prompt === 'none';
    const timer = isSilent
      ? setTimeout(() => {
          if (!settled) {
            settled = true;
            reject(new Error('자동 토큰 갱신 시간 초과'));
          }
        }, 8000)
      : null;

    const finish = (fn: () => void) => {
      if (settled) return;
      settled = true;
      if (timer) clearTimeout(timer);
      fn();
    };

    const tokenClient = oauth2.initTokenClient({
      client_id: trimmed,
      scope: DRIVE_SCOPE,
      hint: loginHint || undefined,
      callback: (resp) => {
        finish(() => {
          if (resp.error || !resp.access_token) {
            reject(new Error(resp.error_description || resp.error || 'Google 로그인에 실패했습니다.'));
            return;
          }
          resolve({
            accessToken: resp.access_token,
            expiresIn: resp.expires_in ?? 3500,
          });
        });
      },
      error_callback: (err) => {
        finish(() => {
          if (err.type === 'popup_closed') {
            reject(new Error('Google 로그인 창이 닫혔습니다.'));
          } else {
            reject(new Error(err.message || 'Google 로그인 팝업이 차단되었습니다.'));
          }
        });
      },
    });

    tokenClient.requestAccessToken({
      prompt,
      hint: loginHint || undefined,
    });
  });
}

export function revokeDriveToken(token: string) {
  try {
    window.google?.accounts?.oauth2?.revoke?.(token);
  } catch {
    // Ignore revoke errors
  }
}

async function driveFetch(token: string, url: string, init?: RequestInit): Promise<Response> {
  const headers = new Headers(init?.headers);
  headers.set('Authorization', `Bearer ${token}`);
  const resp = await fetch(url, { ...init, headers });
  if (resp.status === 401) {
    throw new DriveAuthExpiredError();
  }
  return resp;
}

export async function fetchDriveUserEmail(token: string): Promise<string | null> {
  try {
    const resp = await driveFetch(
      token,
      'https://www.googleapis.com/drive/v3/about?fields=user(emailAddress,displayName)'
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as { user?: { emailAddress?: string } };
    return data.user?.emailAddress ?? null;
  } catch {
    return null;
  }
}

export async function ensureSyncFolder(token: string): Promise<string> {
  const q = encodeURIComponent(
    `name = '${SYNC_FOLDER_NAME}' and mimeType = 'application/vnd.google-apps.folder' and trashed = false`
  );
  const searchResp = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,name)&spaces=drive`
  );
  if (!searchResp.ok) {
    throw new Error(`Google Drive 폴더 조회 실패 (HTTP ${searchResp.status})`);
  }
  const searchData = (await searchResp.json()) as { files?: { id: string }[] };
  if (searchData.files && searchData.files.length > 0) {
    return searchData.files[0].id;
  }

  const createResp = await driveFetch(token, 'https://www.googleapis.com/drive/v3/files?fields=id', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      name: SYNC_FOLDER_NAME,
      mimeType: 'application/vnd.google-apps.folder',
    }),
  });
  if (!createResp.ok) {
    throw new Error(`Google Drive '${SYNC_FOLDER_NAME}' 폴더 생성 실패 (HTTP ${createResp.status})`);
  }
  const created = (await createResp.json()) as { id: string };
  return created.id;
}

export interface RemoteSyncFileMeta {
  id: string;
  modifiedTime: string;
  size?: string;
}

export async function findSyncFile(
  token: string,
  folderId: string
): Promise<RemoteSyncFileMeta | null> {
  const q = encodeURIComponent(
    `name = '${SYNC_FILE_NAME}' and '${folderId}' in parents and trashed = false`
  );
  const resp = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files?q=${q}&fields=files(id,modifiedTime,size)&orderBy=modifiedTime desc&spaces=drive`
  );
  if (!resp.ok) {
    throw new Error(`동기화 파일 조회 실패 (HTTP ${resp.status})`);
  }
  const data = (await resp.json()) as { files?: RemoteSyncFileMeta[] };
  return data.files?.[0] ?? null;
}

export async function getSyncFileMeta(
  token: string,
  fileId: string
): Promise<RemoteSyncFileMeta | null> {
  const resp = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?fields=id,modifiedTime,size,trashed`
  );
  if (resp.status === 404) return null;
  if (!resp.ok) {
    throw new Error(`동기화 상태 확인 실패 (HTTP ${resp.status})`);
  }
  const data = (await resp.json()) as RemoteSyncFileMeta & { trashed?: boolean };
  if (data.trashed) return null;
  return { id: data.id, modifiedTime: data.modifiedTime, size: data.size };
}

export async function uploadSyncSnapshot(
  token: string,
  folderId: string,
  existingFileId: string | null,
  blob: Blob
): Promise<RemoteSyncFileMeta> {
  const boundary = 'aether_os_sync_boundary_' + Math.random().toString(36).slice(2);
  const metadata = existingFileId
    ? { name: SYNC_FILE_NAME, mimeType: 'application/zip' }
    : { name: SYNC_FILE_NAME, parents: [folderId], mimeType: 'application/zip' };

  const metaPart =
    `--${boundary}\r\n` +
    `Content-Type: application/json; charset=UTF-8\r\n\r\n` +
    `${JSON.stringify(metadata)}\r\n` +
    `--${boundary}\r\n` +
    `Content-Type: application/zip\r\n\r\n`;
  const closePart = `\r\n--${boundary}--`;

  const body = new Blob([metaPart, blob, closePart], {
    type: `multipart/related; boundary=${boundary}`,
  });

  const url = existingFileId
    ? `https://www.googleapis.com/upload/drive/v3/files/${encodeURIComponent(existingFileId)}?uploadType=multipart&fields=id,modifiedTime,size`
    : `https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id,modifiedTime,size`;

  const resp = await driveFetch(token, url, {
    method: existingFileId ? 'PATCH' : 'POST',
    headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
    body,
  });

  if (!resp.ok) {
    throw new Error(`Google Drive 업로드 실패 (HTTP ${resp.status})`);
  }
  return (await resp.json()) as RemoteSyncFileMeta;
}

export async function downloadSyncSnapshot(token: string, fileId: string): Promise<Blob> {
  const resp = await driveFetch(
    token,
    `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(fileId)}?alt=media`
  );
  if (!resp.ok) {
    throw new Error(`Google Drive 다운로드 실패 (HTTP ${resp.status})`);
  }
  return resp.blob();
}
