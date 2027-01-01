import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import JSZip from 'jszip';
import type {
  DesktopWidgetsConfig,
  KanbanCard,
  ShellModePreference,
  VfsNode,
} from '../types';
import { getBaseName, getParentPath, guessMimeType, joinPath, normalizePath } from './pathUtils';

export type SnapshotReason =
  | 'manual'
  | 'pre-sync-pull'
  | 'pre-zip-import'
  | 'pre-reset'
  | 'pre-merge';

export interface VfsSnapshotRecord {
  id: string;
  label: string;
  reason: SnapshotReason;
  createdAt: number;
  fileCount: number;
  totalBytes: number;
  nodes: Record<string, VfsNode>;
}

interface PersonalOsDB extends DBSchema {
  vfs_nodes: {
    key: string;
    value: VfsNode;
    indexes: {
      'by-parent': string;
    };
  };
  vfs_snapshots: {
    key: string;
    value: VfsSnapshotRecord;
  };
}

const DB_NAME = 'aether-personal-os-v1';
const DB_VERSION = 2;
const MAX_LOCAL_SNAPSHOTS = 10;

let dbPromise: Promise<IDBPDatabase<PersonalOsDB>> | null = null;

export function getVfsDb(): Promise<IDBPDatabase<PersonalOsDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PersonalOsDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('vfs_nodes')) {
          const store = db.createObjectStore('vfs_nodes', { keyPath: 'path' });
          store.createIndex('by-parent', 'parentPath');
        }
        if (!db.objectStoreNames.contains('vfs_snapshots')) {
          db.createObjectStore('vfs_snapshots', { keyPath: 'id' });
        }
      },
    });
  }
  return dbPromise;
}

export async function saveLocalSnapshot(
  nodes: Record<string, VfsNode>,
  label: string,
  reason: SnapshotReason
): Promise<VfsSnapshotRecord> {
  const db = await getVfsDb();
  let fileCount = 0;
  let totalBytes = 0;
  for (const n of Object.values(nodes)) {
    if (n.type === 'file') {
      fileCount++;
      totalBytes += n.size || 0;
    }
  }
  const record: VfsSnapshotRecord = {
    id: `snap-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    label,
    reason,
    createdAt: Date.now(),
    fileCount,
    totalBytes,
    nodes,
  };
  await db.put('vfs_snapshots', record);

  // Prune oldest snapshots beyond MAX_LOCAL_SNAPSHOTS
  const all = await db.getAll('vfs_snapshots');
  if (all.length > MAX_LOCAL_SNAPSHOTS) {
    all.sort((a, b) => b.createdAt - a.createdAt);
    const toDelete = all.slice(MAX_LOCAL_SNAPSHOTS);
    const tx = db.transaction('vfs_snapshots', 'readwrite');
    for (const old of toDelete) {
      await tx.store.delete(old.id);
    }
    await tx.done;
  }

  return record;
}

export async function listLocalSnapshots(): Promise<VfsSnapshotRecord[]> {
  const db = await getVfsDb();
  const all = await db.getAll('vfs_snapshots');
  return all.sort((a, b) => b.createdAt - a.createdAt);
}

export async function deleteLocalSnapshot(id: string): Promise<void> {
  const db = await getVfsDb();
  await db.delete('vfs_snapshots', id);
}

function makeFolder(path: string, now: number): VfsNode {
  const norm = normalizePath(path);
  return {
    path: norm,
    name: norm === '/' ? '/' : getBaseName(norm),
    parentPath: getParentPath(norm),
    type: 'folder',
    mimeType: 'inode/directory',
    size: 0,
    createdAt: now,
    updatedAt: now,
  };
}

export const LEGACY_DEMO_FILE_PATHS: readonly string[] = [
  '/Desktop/시작 가이드.md',
  '/Desktop/빠른 메모.txt',
  '/Desktop/demo-script.js',
  '/Documents/워크스페이스 로드맵.md',
  '/Documents/예산-및-지출내역.csv',
  '/Documents/system-config.json',
  '/Documents/preview-card.html',
  '/Pictures/Alpine-Fjord.jpg',
  '/Pictures/Coastal-Mist.jpg',
  '/Pictures/Desert-Dunes.jpg',
  '/Music/Morning-Horizon.wav',
  '/Music/Deep-Focus-Chime.wav',
];

const DEMO_CLEANUP_FLAG = 'aether-os-demo-cleanup-v1';

export async function createDefaultSeedNodes(): Promise<VfsNode[]> {
  const now = Date.now();
  return [
    makeFolder('/', now),
    makeFolder('/Desktop', now),
    makeFolder('/Documents', now),
    makeFolder('/Pictures', now),
    makeFolder('/Music', now),
    makeFolder('/Downloads', now),
    makeFolder('/Fonts', now),
    makeFolder('/Trash', now),
  ];
}

export async function loadOrSeedVfs(): Promise<Record<string, VfsNode>> {
  const db = await getVfsDb();
  const existing = await db.getAll('vfs_nodes');
  if (existing.length > 0) {
    const map: Record<string, VfsNode> = {};
    for (const node of existing) {
      map[node.path] = node;
    }

    // Ensure /Fonts directory exists for existing workspaces
    if (!map['/Fonts']) {
      const fontsFolder = makeFolder('/Fonts', Date.now());
      await db.put('vfs_nodes', fontsFolder);
      map['/Fonts'] = fontsFolder;
    }

    // One-time cleanup of built-in demo files for existing workspaces
    const shouldCleanup =
      typeof localStorage !== 'undefined' && localStorage.getItem(DEMO_CLEANUP_FLAG) !== 'done';
    if (shouldCleanup) {
      const toDelete = LEGACY_DEMO_FILE_PATHS.filter((p) => Boolean(map[p]));
      if (toDelete.length > 0) {
        const tx = db.transaction('vfs_nodes', 'readwrite');
        for (const p of toDelete) {
          await tx.store.delete(p);
          delete map[p];
        }
        await tx.done;
      }
      localStorage.setItem(DEMO_CLEANUP_FLAG, 'done');
    }

    return map;
  }

  const seeded = await createDefaultSeedNodes();
  const tx = db.transaction('vfs_nodes', 'readwrite');
  const map: Record<string, VfsNode> = {};
  for (const node of seeded) {
    await tx.store.put(node);
    map[node.path] = node;
  }
  await tx.done;
  if (typeof localStorage !== 'undefined') {
    localStorage.setItem(DEMO_CLEANUP_FLAG, 'done');
  }
  return map;
}

export async function persistNodeToDb(node: VfsNode): Promise<void> {
  const db = await getVfsDb();
  await db.put('vfs_nodes', node);
}

export async function deleteNodesFromDb(paths: string[]): Promise<void> {
  const db = await getVfsDb();
  const tx = db.transaction('vfs_nodes', 'readwrite');
  for (const p of paths) {
    await tx.store.delete(p);
  }
  await tx.done;
}

export async function resetAllVfsInDb(): Promise<Record<string, VfsNode>> {
  const db = await getVfsDb();
  await db.clear('vfs_nodes');
  return loadOrSeedVfs();
}

export async function replaceAllVfsInDb(
  nodes: Record<string, VfsNode>
): Promise<Record<string, VfsNode>> {
  const db = await getVfsDb();
  const tx = db.transaction('vfs_nodes', 'readwrite');
  await tx.store.clear();
  for (const node of Object.values(nodes)) {
    await tx.store.put(node);
  }
  await tx.done;
  return nodes;
}

export interface SyncSnapshotSettings {
  theme: 'dark' | 'light';
  accent: 'ocean' | 'emerald' | 'amber' | 'coral' | 'slate';
  wallpaper: string;
  dockSize: 'compact' | 'normal' | 'large';
  glassBlur: boolean;
  soundEnabled: boolean;
  username: string;
  lockPasscode: string;
  notes: {
    id: string;
    title: string;
    content: string;
    tone: 'sand' | 'sky' | 'mint' | 'rose';
    todos: { id: string; text: string; done: boolean }[];
    updatedAt: number;
  }[];
  kanbanCards?: KanbanCard[];
  widgets?: DesktopWidgetsConfig;
  shellMode?: ShellModePreference;
  desktopSnapToGrid?: boolean;
  systemFont?: string;
  monoFont?: string;
}

export interface SyncSnapshotPayload {
  version: 1;
  savedAt: number;
  nodes: Record<string, VfsNode>;
  settings: SyncSnapshotSettings;
}

export async function buildSyncSnapshotZip(
  nodes: Record<string, VfsNode>,
  settings: SyncSnapshotSettings
): Promise<Blob> {
  const zip = new JSZip();
  const payload: SyncSnapshotPayload = {
    version: 1,
    savedAt: Date.now(),
    nodes,
    settings,
  };
  zip.file('aether-state.json', JSON.stringify(payload));
  return zip.generateAsync({
    type: 'blob',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
  });
}

export async function parseSyncSnapshotZip(blob: Blob): Promise<SyncSnapshotPayload | null> {
  const zip = await JSZip.loadAsync(blob);
  const stateEntry = zip.file('aether-state.json');
  if (!stateEntry) return null;
  const raw = await stateEntry.async('string');
  const parsed = JSON.parse(raw) as SyncSnapshotPayload;
  if (!parsed || parsed.version !== 1 || !parsed.nodes || typeof parsed.nodes !== 'object') {
    return null;
  }
  return parsed;
}

export async function buildZipFromNodes(
  nodes: Record<string, VfsNode>,
  rootPath = '/'
): Promise<Blob> {
  const zip = new JSZip();
  const normRoot = normalizePath(rootPath);

  const entries = Object.values(nodes).filter((n) => {
    if (n.path === '/') return false;
    if (normRoot === '/') return !n.path.startsWith('/Trash');
    return n.path === normRoot || n.path.startsWith(normRoot + '/');
  });

  for (const node of entries) {
    const relPath =
      normRoot === '/'
        ? node.path.slice(1)
        : node.path === normRoot
          ? node.name
          : `${getBaseName(normRoot)}/${node.path.slice(normRoot.length + 1)}`;

    if (!relPath) continue;

    if (node.type === 'folder') {
      zip.folder(relPath);
    } else {
      const content = node.content ?? '';
      if (content.startsWith('data:')) {
        const commaIdx = content.indexOf(',');
        const meta = content.slice(0, commaIdx);
        const body = content.slice(commaIdx + 1);
        if (meta.includes(';base64')) {
          zip.file(relPath, body, { base64: true });
        } else {
          zip.file(relPath, decodeURIComponent(body));
        }
      } else if (content.includes('wallpapers/')) {
        try {
          const resp = await fetch(content);
          const buf = await resp.arrayBuffer();
          zip.file(relPath, buf);
        } catch {
          zip.file(relPath, content);
        }
      } else {
        zip.file(relPath, content);
      }
    }
  }

  return zip.generateAsync({ type: 'blob' });
}

export async function extractZipToEntries(
  zipFile: Blob | ArrayBuffer,
  targetDir = '/'
): Promise<{ folders: string[]; files: { path: string; content: string; mimeType: string }[] }> {
  const zip = await JSZip.loadAsync(zipFile);
  const folders = new Set<string>();
  const files: { path: string; content: string; mimeType: string }[] = [];

  const ensureParentFolders = (fullPath: string) => {
    const parts = normalizePath(fullPath).split('/').filter(Boolean);
    let acc = '';
    for (let i = 0; i < parts.length - 1; i++) {
      acc += '/' + parts[i];
      folders.add(acc);
    }
  };

  for (const [relativePath, entry] of Object.entries(zip.files)) {
    const cleanRel = relativePath.replace(/^\/+|\/+$/g, '');
    if (!cleanRel || cleanRel.startsWith('__MACOSX')) continue;
    const destPath = joinPath(targetDir, cleanRel);
    ensureParentFolders(destPath);

    if (entry.dir) {
      folders.add(destPath);
    } else {
      const mime = guessMimeType(destPath);
      if (
        mime.startsWith('image/') ||
        mime.startsWith('audio/') ||
        mime.startsWith('video/') ||
        mime.startsWith('font/') ||
        mime.startsWith('model/') ||
        mime === 'application/pdf' ||
        mime === 'application/x-hwp' ||
        mime === 'application/hwp+zip' ||
        mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
        mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
        mime === 'application/x-shockwave-flash' ||
        mime === 'application/x-sqlite3' ||
        mime === 'application/zip'
      ) {
        const b64 = await entry.async('base64');
        files.push({
          path: destPath,
          content: `data:${mime};base64,${b64}`,
          mimeType: mime,
        });
      } else {
        const text = await entry.async('string');
        files.push({
          path: destPath,
          content: text,
          mimeType: mime,
        });
      }
    }
  }

  return {
    folders: Array.from(folders).sort((a, b) => a.length - b.length),
    files,
  };
}
