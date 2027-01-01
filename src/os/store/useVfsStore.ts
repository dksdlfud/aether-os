import { create } from 'zustand';
import { decryptVaultPayload, encryptVaultPayload } from '../crypto/aesVault';
import { APP_DEFINITIONS } from '../registry/apps';
import type { VfsNode } from '../types';
import {
  buildZipFromNodes,
  deleteNodesFromDb,
  extractZipToEntries,
  loadOrSeedVfs,
  persistNodeToDb,
  replaceAllVfsInDb,
  resetAllVfsInDb,
  saveLocalSnapshot,
} from '../vfs/db';
import {
  getAssociatedApp,
  getBaseName,
  getParentPath,
  guessMimeType,
  isEncryptedNode,
  isFontNode,
  joinPath,
  normalizePath,
} from '../vfs/pathUtils';
import { useSystemStore } from './useSystemStore';
import { useWindowStore } from './useWindowStore';

interface ClipboardState {
  mode: 'copy' | 'cut';
  paths: string[];
}

interface VfsState {
  nodes: Record<string, VfsNode>;
  isReady: boolean;
  clipboard: ClipboardState | null;
  fontsVersion: number;
  picturesVersion: number;
  desktopVersion: number;
  trashCount: number;

  initVfs: () => Promise<void>;
  listChildren: (dirPath: string) => VfsNode[];
  getNode: (path: string) => VfsNode | undefined;
  exists: (path: string) => boolean;
  getUniquePath: (dirPath: string, desiredName: string) => string;

  createFolder: (parentDir: string, folderName?: string) => Promise<VfsNode>;
  writeFile: (path: string, content: string, mimeOverride?: string) => Promise<VfsNode>;
  createFile: (parentDir: string, fileName?: string, content?: string) => Promise<VfsNode>;
  renameNode: (oldPath: string, newName: string) => Promise<VfsNode | null>;
  moveNode: (srcPath: string, targetDir: string) => Promise<VfsNode | null>;
  copyNode: (srcPath: string, targetDir: string) => Promise<VfsNode | null>;

  trashNode: (path: string) => Promise<void>;
  restoreFromTrash: (trashPath: string) => Promise<void>;
  deletePermanently: (path: string) => Promise<void>;
  emptyTrash: () => Promise<void>;

  setClipboard: (mode: 'copy' | 'cut', paths: string[]) => void;
  pasteClipboard: (targetDir: string) => Promise<void>;

  importExternalFiles: (files: FileList | File[], targetDir: string) => Promise<number>;
  mountLocalFolderPicker: (targetParent?: string) => Promise<string | null>;
  compressPathToZip: (sourcePath: string) => Promise<VfsNode | null>;
  extractZipNode: (zipNodePath: string) => Promise<void>;
  exportFullBackupZip: () => Promise<void>;
  importFullBackupZip: (file: File) => Promise<void>;
  factoryResetVfs: () => Promise<void>;
  replaceAllNodes: (nodes: Record<string, VfsNode>) => Promise<void>;

  updateDesktopPos: (path: string, pos: { x: number; y: number } | undefined) => Promise<void>;
  resetDesktopPositions: () => Promise<void>;
  toggleNodeTag: (path: string, tag: import('../types').FileTagId) => Promise<void>;
  toggleNodeStarred: (path: string) => Promise<void>;
  encryptNodeWithPassword: (path: string, passphrase: string) => Promise<VfsNode | null>;
  decryptNodeWithPassword: (path: string, passphrase: string) => Promise<VfsNode | null>;

  openNode: (nodeOrPath: VfsNode | string) => void;
  searchNodes: (query: string) => VfsNode[];
  getTotalUsedBytes: () => number;
}

const PROTECTED_PATHS = new Set([
  '/',
  '/Desktop',
  '/Documents',
  '/Pictures',
  '/Music',
  '/Downloads',
  '/Fonts',
  '/Trash',
]);

function computeDirSignatures(nodes: Record<string, VfsNode>) {
  const fonts: string[] = [];
  const pictures: string[] = [];
  const desktop: string[] = [];
  let trashCount = 0;

  for (const n of Object.values(nodes)) {
    if (n.parentPath === '/Trash') {
      trashCount++;
    } else if (n.parentPath === '/Fonts') {
      fonts.push(`${n.path}:${n.updatedAt}`);
    } else if (n.path.startsWith('/Pictures/')) {
      pictures.push(`${n.path}:${n.updatedAt}`);
    } else if (n.parentPath === '/Desktop') {
      const pos = n.desktopPos ? `${n.desktopPos.x},${n.desktopPos.y}` : '';
      desktop.push(`${n.path}:${n.updatedAt}:${pos}`);
    }
  }
  fonts.sort();
  pictures.sort();
  desktop.sort();
  return {
    fontsSig: fonts.join('|'),
    picturesSig: pictures.join('|'),
    desktopSig: desktop.join('|'),
    trashCount,
  };
}

export const useVfsStore = create<VfsState>((rawSet, get) => {
  let prevFontsSig = '';
  let prevPicturesSig = '';
  let prevDesktopSig = '';

  const set: typeof rawSet = (partial, replace) => {
    const computeWithDerived = (state: VfsState): Partial<VfsState> => {
      const resolved = typeof partial === 'function' ? partial(state) : partial;
      if (!resolved || !('nodes' in resolved) || !resolved.nodes) {
        return resolved as Partial<VfsState>;
      }
      const sigs = computeDirSignatures(resolved.nodes);
      const next: Partial<VfsState> = {
        ...resolved,
        trashCount: sigs.trashCount,
      };
      if (sigs.fontsSig !== prevFontsSig) {
        prevFontsSig = sigs.fontsSig;
        next.fontsVersion = state.fontsVersion + 1;
      }
      if (sigs.picturesSig !== prevPicturesSig) {
        prevPicturesSig = sigs.picturesSig;
        next.picturesVersion = state.picturesVersion + 1;
      }
      if (sigs.desktopSig !== prevDesktopSig) {
        prevDesktopSig = sigs.desktopSig;
        next.desktopVersion = state.desktopVersion + 1;
      }
      return next;
    };

    if (replace) {
      rawSet((state) => computeWithDerived(state) as VfsState, true);
    } else {
      rawSet((state) => computeWithDerived(state));
    }
  };

  return {
  nodes: {},
  isReady: false,
  clipboard: null,
  fontsVersion: 0,
  picturesVersion: 0,
  desktopVersion: 0,
  trashCount: 0,

  initVfs: async () => {
    if (get().isReady) return;
    const loaded = await loadOrSeedVfs();
    set({ nodes: loaded, isReady: true });
  },

  listChildren: (dirPath) => {
    const norm = normalizePath(dirPath);
    return Object.values(get().nodes)
      .filter((n) => n.parentPath === norm)
      .sort((a, b) => {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return a.name.localeCompare(b.name, 'ko');
      });
  },

  getNode: (path) => get().nodes[normalizePath(path)],

  exists: (path) => Boolean(get().nodes[normalizePath(path)]),

  getUniquePath: (dirPath, desiredName) => {
    const normDir = normalizePath(dirPath);
    const candidate = joinPath(normDir, desiredName);
    if (!get().exists(candidate)) return candidate;

    const dotIdx = desiredName.lastIndexOf('.');
    const stem = dotIdx > 0 ? desiredName.slice(0, dotIdx) : desiredName;
    const ext = dotIdx > 0 ? desiredName.slice(dotIdx) : '';

    let counter = 2;
    while (counter < 999) {
      const next = joinPath(normDir, `${stem} (${counter})${ext}`);
      if (!get().exists(next)) return next;
      counter++;
    }
    return joinPath(normDir, `${stem}-${Date.now()}${ext}`);
  },

  createFolder: async (parentDir, folderName = '새 폴더') => {
    const uniquePath = get().getUniquePath(parentDir, folderName);
    const now = Date.now();
    const node: VfsNode = {
      path: uniquePath,
      name: getBaseName(uniquePath),
      parentPath: getParentPath(uniquePath),
      type: 'folder',
      mimeType: 'inode/directory',
      size: 0,
      createdAt: now,
      updatedAt: now,
    };
    await persistNodeToDb(node);
    set((s) => ({ nodes: { ...s.nodes, [node.path]: node } }));
    return node;
  },

  writeFile: async (path, content, mimeOverride) => {
    const norm = normalizePath(path);
    const parent = getParentPath(norm) ?? '/';
    // Ensure parent folders exist
    if (parent !== '/' && !get().exists(parent)) {
      const parts = parent.split('/').filter(Boolean);
      let acc = '';
      for (const part of parts) {
        acc += '/' + part;
        if (!get().exists(acc)) {
          const now = Date.now();
          const folderNode: VfsNode = {
            path: acc,
            name: part,
            parentPath: getParentPath(acc),
            type: 'folder',
            mimeType: 'inode/directory',
            size: 0,
            createdAt: now,
            updatedAt: now,
          };
          await persistNodeToDb(folderNode);
          set((s) => ({ nodes: { ...s.nodes, [folderNode.path]: folderNode } }));
        }
      }
    }

    const existing = get().getNode(norm);
    const now = Date.now();
    const name = getBaseName(norm);
    const node: VfsNode = {
      path: norm,
      name,
      parentPath: parent,
      type: 'file',
      mimeType: mimeOverride ?? existing?.mimeType ?? guessMimeType(name),
      size: new Blob([content]).size,
      content,
      createdAt: existing?.createdAt ?? now,
      updatedAt: now,
      desktopPos: existing?.desktopPos,
    };

    await persistNodeToDb(node);
    set((s) => ({ nodes: { ...s.nodes, [node.path]: node } }));
    return node;
  },

  createFile: async (parentDir, fileName = '제목 없음.md', content = '') => {
    const uniquePath = get().getUniquePath(parentDir, fileName);
    return get().writeFile(uniquePath, content);
  },

  renameNode: async (oldPath, newName) => {
    const normOld = normalizePath(oldPath);
    if (PROTECTED_PATHS.has(normOld)) return null;
    const cleanName = newName.trim().replace(/[\\/]/g, '');
    if (!cleanName) return null;

    const node = get().getNode(normOld);
    if (!node || !node.parentPath) return null;
    if (node.name === cleanName) return node;

    const targetPath = get().getUniquePath(node.parentPath, cleanName);
    const allNodes = Object.values(get().nodes);
    const descendants = allNodes.filter(
      (n) => n.path === normOld || n.path.startsWith(normOld + '/')
    );

    const toDelete: string[] = [];
    const updatedMap = { ...get().nodes };
    const now = Date.now();

    for (const item of descendants) {
      toDelete.push(item.path);
      delete updatedMap[item.path];

      const suffix = item.path.slice(normOld.length);
      const nextPath = targetPath + suffix;
      const isRootRenamed = item.path === normOld;
      const nextName = isRootRenamed ? getBaseName(targetPath) : item.name;
      const nextMime =
        isRootRenamed && item.type === 'file' ? guessMimeType(nextName) : item.mimeType;

      const moved: VfsNode = {
        ...item,
        path: nextPath,
        name: nextName,
        parentPath: getParentPath(nextPath),
        mimeType: nextMime,
        updatedAt: now,
      };
      updatedMap[nextPath] = moved;
      await persistNodeToDb(moved);
    }

    await deleteNodesFromDb(toDelete);
    set({ nodes: updatedMap });
    return updatedMap[targetPath] ?? null;
  },

  moveNode: async (srcPath, targetDir) => {
    const normSrc = normalizePath(srcPath);
    const normDestDir = normalizePath(targetDir);
    if (PROTECTED_PATHS.has(normSrc)) return null;
    const srcNode = get().getNode(normSrc);
    if (!srcNode) return null;
    if (srcNode.parentPath === normDestDir) return srcNode;
    if (normDestDir === normSrc || normDestDir.startsWith(normSrc + '/')) {
      useSystemStore.getState().notify('이동 불가', '하위 폴더로 자기 자신을 이동할 수 없습니다.', 'warning');
      return null;
    }

    const newRootPath = get().getUniquePath(normDestDir, srcNode.name);
    const descendants = Object.values(get().nodes).filter(
      (n) => n.path === normSrc || n.path.startsWith(normSrc + '/')
    );

    const toDelete: string[] = [];
    const updatedMap = { ...get().nodes };
    const now = Date.now();

    for (const item of descendants) {
      toDelete.push(item.path);
      delete updatedMap[item.path];

      const suffix = item.path.slice(normSrc.length);
      const nextPath = newRootPath + suffix;
      const moved: VfsNode = {
        ...item,
        path: nextPath,
        name: item.path === normSrc ? getBaseName(newRootPath) : item.name,
        parentPath: getParentPath(nextPath),
        updatedAt: now,
      };
      updatedMap[nextPath] = moved;
      await persistNodeToDb(moved);
    }

    await deleteNodesFromDb(toDelete);
    set({ nodes: updatedMap });
    return updatedMap[newRootPath] ?? null;
  },

  copyNode: async (srcPath, targetDir) => {
    const normSrc = normalizePath(srcPath);
    const normDestDir = normalizePath(targetDir);
    const srcNode = get().getNode(normSrc);
    if (!srcNode || normSrc === '/') return null;
    if (normDestDir.startsWith(normSrc + '/')) return null;

    const desiredName =
      srcNode.parentPath === normDestDir ? `${srcNode.name} 복사본` : srcNode.name;
    const newRootPath = get().getUniquePath(normDestDir, desiredName);
    const descendants = Object.values(get().nodes).filter(
      (n) => n.path === normSrc || n.path.startsWith(normSrc + '/')
    );

    const updatedMap = { ...get().nodes };
    const now = Date.now();

    for (const item of descendants) {
      const suffix = item.path.slice(normSrc.length);
      const nextPath = newRootPath + suffix;
      const cloned: VfsNode = {
        ...item,
        path: nextPath,
        name: item.path === normSrc ? getBaseName(newRootPath) : item.name,
        parentPath: getParentPath(nextPath),
        createdAt: now,
        updatedAt: now,
      };
      updatedMap[nextPath] = cloned;
      await persistNodeToDb(cloned);
    }

    set({ nodes: updatedMap });
    return updatedMap[newRootPath] ?? null;
  },

  trashNode: async (path) => {
    const norm = normalizePath(path);
    if (PROTECTED_PATHS.has(norm)) return;
    if (norm.startsWith('/Trash/')) {
      await get().deletePermanently(norm);
      return;
    }
    const srcNode = get().getNode(norm);
    if (!srcNode) return;

    const moved = await get().moveNode(norm, '/Trash');
    if (moved) {
      const tagged: VfsNode = {
        ...moved,
        trashedFrom: srcNode.parentPath ?? '/Desktop',
        trashedName: srcNode.name,
      };
      await persistNodeToDb(tagged);
      set((s) => ({ nodes: { ...s.nodes, [tagged.path]: tagged } }));
    }
  },

  restoreFromTrash: async (trashPath) => {
    const node = get().getNode(trashPath);
    if (!node) return;
    const destParent =
      node.trashedFrom && get().exists(node.trashedFrom) ? node.trashedFrom : '/Desktop';
    const moved = await get().moveNode(node.path, destParent);
    if (moved) {
      const cleaned: VfsNode = {
        ...moved,
        trashedFrom: undefined,
        trashedName: undefined,
      };
      await persistNodeToDb(cleaned);
      set((s) => ({ nodes: { ...s.nodes, [cleaned.path]: cleaned } }));
      useSystemStore.getState().notify('복원 완료', `'${cleaned.name}' 항목이 복원되었습니다.`, 'success');
    }
  },

  deletePermanently: async (path) => {
    const norm = normalizePath(path);
    if (PROTECTED_PATHS.has(norm)) return;
    const targets = Object.keys(get().nodes).filter(
      (p) => p === norm || p.startsWith(norm + '/')
    );
    if (targets.length === 0) return;

    const updatedMap = { ...get().nodes };
    for (const p of targets) {
      delete updatedMap[p];
    }
    await deleteNodesFromDb(targets);
    set({ nodes: updatedMap });
  },

  emptyTrash: async () => {
    const targets = Object.keys(get().nodes).filter((p) => p.startsWith('/Trash/'));
    if (targets.length === 0) return;
    const updatedMap = { ...get().nodes };
    for (const p of targets) {
      delete updatedMap[p];
    }
    await deleteNodesFromDb(targets);
    set({ nodes: updatedMap });
    useSystemStore.getState().notify('휴지통 비우기 완료', `${targets.length}개 항목을 영구 삭제했습니다.`, 'info');
  },

  setClipboard: (mode, paths) => {
    set({ clipboard: { mode, paths } });
  },

  pasteClipboard: async (targetDir) => {
    const clip = get().clipboard;
    if (!clip || clip.paths.length === 0) return;
    for (const p of clip.paths) {
      if (clip.mode === 'copy') {
        await get().copyNode(p, targetDir);
      } else {
        await get().moveNode(p, targetDir);
      }
    }
    if (clip.mode === 'cut') {
      set({ clipboard: null });
    }
  },

  importExternalFiles: async (files, targetDir) => {
    const list = Array.from(files);
    let count = 0;

    for (const file of list) {
      const rel = (file as File & { webkitRelativePath?: string }).webkitRelativePath;
      const destPath = rel
        ? joinPath(targetDir, rel)
        : get().getUniquePath(targetDir, file.name);

      if (file.name.toLowerCase().endsWith('.zip') && !rel) {
        await get().writeFile(destPath, await readFileAsDataUrl(file), 'application/zip');
        count++;
        continue;
      }

      const mime = file.type || guessMimeType(file.name);
      const lowerName = file.name.toLowerCase();
      const isBinary =
        mime.startsWith('image/') ||
        mime.startsWith('audio/') ||
        mime.startsWith('video/') ||
        mime.startsWith('font/') ||
        mime.startsWith('model/') ||
        mime === 'application/pdf' ||
        mime === 'application/zip' ||
        mime === 'application/x-hwp' ||
        mime === 'application/hwp+zip' ||
        mime === 'application/haansofthwp' ||
        mime === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document' ||
        mime === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' ||
        mime === 'application/vnd.openxmlformats-officedocument.presentationml.presentation' ||
        mime === 'application/x-shockwave-flash' ||
        mime === 'application/x-sqlite3' ||
        lowerName.endsWith('.hwp') ||
        lowerName.endsWith('.hwpx') ||
        lowerName.endsWith('.hml') ||
        lowerName.endsWith('.docx') ||
        lowerName.endsWith('.xlsx') ||
        lowerName.endsWith('.pptx') ||
        lowerName.endsWith('.swf') ||
        lowerName.endsWith('.sqlite') ||
        lowerName.endsWith('.sqlite3') ||
        lowerName.endsWith('.db') ||
        lowerName.endsWith('.glb') ||
        lowerName.endsWith('.stl') ||
        lowerName.endsWith('.ttf') ||
        lowerName.endsWith('.otf') ||
        lowerName.endsWith('.woff') ||
        lowerName.endsWith('.woff2');

      const content = isBinary ? await readFileAsDataUrl(file) : await file.text();
      await get().writeFile(destPath, content, mime);
      count++;
    }

    if (count > 0) {
      useSystemStore
        .getState()
        .notify('파일 가져오기 완료', `${count}개의 파일을 '${targetDir}'에 저장했습니다.`, 'success');
    }
    return count;
  },

  mountLocalFolderPicker: async (targetParent = '/Downloads') => {
    const winAny = window as Window & {
      showDirectoryPicker?: () => Promise<FileSystemDirectoryHandle>;
    };

    if (!winAny.showDirectoryPicker) {
      return null;
    }

    try {
      const dirHandle = await winAny.showDirectoryPicker();
      const mountRootNode = await get().createFolder(targetParent, dirHandle.name);

      const walkDir = async (handle: FileSystemDirectoryHandle, vfsDirPath: string) => {
        const entries = (handle as unknown as { values: () => AsyncIterable<FileSystemHandle> }).values();
        for await (const entry of entries) {
          if (entry.name.startsWith('.') || entry.name === 'node_modules') continue;
          if (entry.kind === 'directory') {
            const subFolder = await get().createFolder(vfsDirPath, entry.name);
            await walkDir(entry as FileSystemDirectoryHandle, subFolder.path);
          } else if (entry.kind === 'file') {
            const file = await (entry as FileSystemFileHandle).getFile();
            if (file.size > 12 * 1024 * 1024) continue; // Skip >12MB individual files
            await get().importExternalFiles([file], vfsDirPath);
          }
        }
      };

      await walkDir(dirHandle, mountRootNode.path);
      useSystemStore
        .getState()
        .notify('로컬 폴더 마운트 완료', `'${dirHandle.name}' 폴더를 VFS에 연결했습니다.`, 'success');
      return mountRootNode.path;
    } catch {
      return null;
    }
  },

  compressPathToZip: async (sourcePath) => {
    const node = get().getNode(sourcePath);
    if (!node || !node.parentPath) return null;
    const blob = await buildZipFromNodes(get().nodes, node.path);
    const dataUrl = await readBlobAsDataUrl(blob);
    const zipPath = get().getUniquePath(node.parentPath, `${node.name}.zip`);
    const created = await get().writeFile(zipPath, dataUrl, 'application/zip');
    useSystemStore
      .getState()
      .notify('ZIP 압축 완료', `'${created.name}' 압축 파일이 생성되었습니다.`, 'success');
    return created;
  },

  extractZipNode: async (zipNodePath) => {
    const node = get().getNode(zipNodePath);
    if (!node || !node.content || !node.parentPath) return;
    const resp = await fetch(node.content);
    const blob = await resp.blob();
    const folderStem = node.name.replace(/\.zip$/i, '');
    const destFolder = await get().createFolder(node.parentPath, folderStem);
    const extracted = await extractZipToEntries(blob, destFolder.path);

    for (const fPath of extracted.folders) {
      if (!get().exists(fPath)) {
        const now = Date.now();
        const folderNode: VfsNode = {
          path: fPath,
          name: getBaseName(fPath),
          parentPath: getParentPath(fPath),
          type: 'folder',
          mimeType: 'inode/directory',
          size: 0,
          createdAt: now,
          updatedAt: now,
        };
        await persistNodeToDb(folderNode);
        set((s) => ({ nodes: { ...s.nodes, [folderNode.path]: folderNode } }));
      }
    }
    for (const fileItem of extracted.files) {
      await get().writeFile(fileItem.path, fileItem.content, fileItem.mimeType);
    }
    useSystemStore
      .getState()
      .notify('압축 해제 완료', `'${destFolder.name}' 폴더에 압축을 해제했습니다.`, 'success');
  },

  exportFullBackupZip: async () => {
    const blob = await buildZipFromNodes(get().nodes, '/');
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    const dateTag = new Date().toISOString().slice(0, 10);
    a.href = url;
    a.download = `aether-os-backup-${dateTag}.zip`;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
    useSystemStore
      .getState()
      .notify('시스템 백업 다운로드', '전체 가상 파일 시스템(.zip)을 내보냈습니다.', 'success');
  },

  importFullBackupZip: async (file) => {
    const currentNodes = get().nodes;
    if (Object.values(currentNodes).some((n) => n.type === 'file')) {
      await saveLocalSnapshot(currentNodes, 'ZIP 백업 복원 전 자동 스냅샷', 'pre-zip-import').catch(() => {});
    }
    const extracted = await extractZipToEntries(file, '/');
    for (const fPath of extracted.folders) {
      if (!get().exists(fPath)) {
        const now = Date.now();
        const folderNode: VfsNode = {
          path: fPath,
          name: getBaseName(fPath),
          parentPath: getParentPath(fPath),
          type: 'folder',
          mimeType: 'inode/directory',
          size: 0,
          createdAt: now,
          updatedAt: now,
        };
        await persistNodeToDb(folderNode);
        set((s) => ({ nodes: { ...s.nodes, [folderNode.path]: folderNode } }));
      }
    }
    for (const fileItem of extracted.files) {
      await get().writeFile(fileItem.path, fileItem.content, fileItem.mimeType);
    }
    useSystemStore
      .getState()
      .notify('백업 복원 완료', `${extracted.files.length}개의 파일을 복원했습니다.`, 'success');
  },

  factoryResetVfs: async () => {
    const currentNodes = get().nodes;
    if (Object.values(currentNodes).some((n) => n.type === 'file')) {
      await saveLocalSnapshot(currentNodes, '초기화 전 자동 스냅샷', 'pre-reset').catch(() => {});
    }
    const seeded = await resetAllVfsInDb();
    set({ nodes: seeded, clipboard: null });
    useSystemStore
      .getState()
      .notify('초기화 완료', '가상 파일 시스템이 초기 상태로 복구되었습니다. (직전 상태는 스냅샷에 보관됨)', 'info');
  },

  replaceAllNodes: async (nextNodes) => {
    const saved = await replaceAllVfsInDb(nextNodes);
    set({ nodes: saved, clipboard: null });
  },

  updateDesktopPos: async (path, pos) => {
    const norm = normalizePath(path);
    const node = get().getNode(norm);
    if (!node) return;
    const updated: VfsNode = {
      ...node,
      desktopPos: pos,
    };
    await persistNodeToDb(updated);
    set((s) => ({ nodes: { ...s.nodes, [updated.path]: updated } }));
  },

  resetDesktopPositions: async () => {
    const desktopItems = get().listChildren('/Desktop');
    const updatedMap = { ...get().nodes };
    for (const item of desktopItems) {
      if (item.desktopPos) {
        const cleaned: VfsNode = { ...item, desktopPos: undefined };
        updatedMap[cleaned.path] = cleaned;
        await persistNodeToDb(cleaned);
      }
    }
    set({ nodes: updatedMap });
    useSystemStore
      .getState()
      .notify('아이콘 자동 정렬', '바탕화면 아이콘이 격자에 맞춰 깔끔하게 정렬되었습니다.', 'info');
  },

  toggleNodeTag: async (path, tag) => {
    const norm = normalizePath(path);
    const node = get().getNode(norm);
    if (!node) return;
    const prevTags = node.tags ?? [];
    const nextTags = prevTags.includes(tag)
      ? prevTags.filter((t) => t !== tag)
      : [...prevTags, tag];
    const updated: VfsNode = {
      ...node,
      tags: nextTags.length > 0 ? nextTags : undefined,
    };
    await persistNodeToDb(updated);
    set((s) => ({ nodes: { ...s.nodes, [updated.path]: updated } }));
  },

  toggleNodeStarred: async (path) => {
    const norm = normalizePath(path);
    const node = get().getNode(norm);
    if (!node) return;
    const updated: VfsNode = {
      ...node,
      starred: !node.starred,
    };
    await persistNodeToDb(updated);
    set((s) => ({ nodes: { ...s.nodes, [updated.path]: updated } }));
  },

  encryptNodeWithPassword: async (path, passphrase) => {
    const norm = normalizePath(path);
    const node = get().getNode(norm);
    if (!node || node.type !== 'file' || !node.parentPath) return null;
    if (isEncryptedNode(node)) {
      throw new Error('이미 암호화된 파일입니다.');
    }

    const cipherText = await encryptVaultPayload(
      {
        origName: node.name,
        origMime: node.mimeType,
        content: node.content ?? '',
      },
      passphrase
    );

    const encPath = get().getUniquePath(node.parentPath, `${node.name}.enc`);
    const created = await get().writeFile(
      encPath,
      cipherText,
      'application/x-aether-encrypted'
    );
    if (node.desktopPos) {
      await get().updateDesktopPos(created.path, node.desktopPos);
    }
    await get().deletePermanently(node.path);

    useSystemStore
      .getState()
      .notify(
        'AES-256 암호화 완료',
        `'${created.name}' 파일이 안전하게 잠겼습니다. (Drive 동기화 시에도 암호화 유지)`,
        'success'
      );
    return get().getNode(created.path) ?? created;
  },

  decryptNodeWithPassword: async (path, passphrase) => {
    const norm = normalizePath(path);
    const node = get().getNode(norm);
    if (!node || node.type !== 'file' || !node.parentPath || !node.content) {
      throw new Error('암호화된 파일을 찾을 수 없습니다.');
    }

    const unlocked = await decryptVaultPayload(node.content, passphrase);
    const restoredPath = get().getUniquePath(node.parentPath, unlocked.origName);
    const restored = await get().writeFile(
      restoredPath,
      unlocked.content,
      unlocked.origMime
    );
    if (node.desktopPos) {
      await get().updateDesktopPos(restored.path, node.desktopPos);
    }
    await get().deletePermanently(node.path);

    useSystemStore
      .getState()
      .notify('복호화 완료', `'${restored.name}' 파일의 잠금이 해제되었습니다.`, 'success');
    return get().getNode(restored.path) ?? restored;
  },

  openNode: (nodeOrPath) => {
    const node =
      typeof nodeOrPath === 'string' ? get().getNode(nodeOrPath) : nodeOrPath;
    if (!node) return;

    if (node.type === 'folder') {
      useWindowStore
        .getState()
        .openApp('files', { initialDir: node.path }, `파일 탐색기 — ${node.name === '/' ? '루트' : node.name}`);
      return;
    }

    if (isEncryptedNode(node)) {
      useSystemStore.getState().openCryptoPrompt({
        mode: 'decrypt',
        targetPath: node.path,
      });
      return;
    }

    if (node.name.toLowerCase().endsWith('.zip')) {
      void get().extractZipNode(node.path);
      return;
    }

    if (isFontNode(node)) {
      if (node.parentPath !== '/Fonts') {
        void (async () => {
          if (!get().exists('/Fonts')) {
            await get().createFolder('/', 'Fonts');
          }
          await get().copyNode(node.path, '/Fonts');
          useSystemStore
            .getState()
            .notify('서체 설치됨', `'${node.name}' 폰트를 /Fonts 폴더에 추가했습니다.`, 'success');
        })();
      }
      useWindowStore
        .getState()
        .openApp('settings', { initialTab: 'fonts' }, '시스템 설정 — 서체 (폰트)');
      return;
    }

    const appId = getAssociatedApp(node);
    const appTitle = APP_DEFINITIONS[appId].name;
    useWindowStore
      .getState()
      .openApp(appId, { filePath: node.path }, `${appTitle} — ${node.name}`);
  },

  searchNodes: (query) => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return Object.values(get().nodes)
      .filter((n) => n.path !== '/' && !n.path.startsWith('/Trash/') && n.name.toLowerCase().includes(q))
      .slice(0, 16);
  },

  getTotalUsedBytes: () =>
    Object.values(get().nodes).reduce((acc, n) => acc + (n.size || 0), 0),
  };
});

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(file);
  });
}

function readBlobAsDataUrl(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}
