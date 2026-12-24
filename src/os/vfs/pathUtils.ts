import { isVaultContent } from '../crypto/aesVault';
import type { AppId, VfsNode } from '../types';

export function normalizePath(rawPath: string, cwd = '/'): string {
  const trimmed = rawPath.trim();
  if (!trimmed) return cwd;
  const full = trimmed.startsWith('/') ? trimmed : `${cwd === '/' ? '' : cwd}/${trimmed}`;
  const parts = full.split('/');
  const stack: string[] = [];
  for (const part of parts) {
    if (!part || part === '.') continue;
    if (part === '..') {
      stack.pop();
    } else {
      stack.push(part);
    }
  }
  return '/' + stack.join('/');
}

export function getParentPath(path: string): string | null {
  const norm = normalizePath(path);
  if (norm === '/') return null;
  const idx = norm.lastIndexOf('/');
  if (idx <= 0) return '/';
  return norm.slice(0, idx);
}

export function getBaseName(path: string): string {
  const norm = normalizePath(path);
  if (norm === '/') return '/';
  const idx = norm.lastIndexOf('/');
  return norm.slice(idx + 1);
}

export function joinPath(parent: string, name: string): string {
  const cleanName = name.replace(/^\/+|\/+$/g, '');
  if (!cleanName) return normalizePath(parent);
  if (parent === '/' || !parent) return `/${cleanName}`;
  return normalizePath(`${parent}/${cleanName}`);
}

export function getExtension(filename: string): string {
  const idx = filename.lastIndexOf('.');
  if (idx <= 0 || idx === filename.length - 1) return '';
  return filename.slice(idx + 1).toLowerCase();
}

export function guessMimeType(filename: string): string {
  const ext = getExtension(filename);
  switch (ext) {
    case 'md':
    case 'markdown':
      return 'text/markdown';
    case 'txt':
    case 'log':
      return 'text/plain';
    case 'js':
    case 'mjs':
    case 'jsx':
    case 'ts':
    case 'tsx':
      return 'application/javascript';
    case 'json':
      return 'application/json';
    case 'csv':
      return 'text/csv';
    case 'tsv':
      return 'text/tab-separated-values';
    case 'pdf':
      return 'application/pdf';
    case 'hwp':
      return 'application/x-hwp';
    case 'hwpx':
      return 'application/hwp+zip';
    case 'hml':
      return 'application/xml';
    case 'docx':
      return 'application/vnd.openxmlformats-officedocument.wordprocessingml.document';
    case 'xlsx':
      return 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
    case 'pptx':
      return 'application/vnd.openxmlformats-officedocument.presentationml.presentation';
    case 'excalidraw':
      return 'application/vnd.excalidraw+json';
    case 'bnote':
      return 'application/vnd.aether.blocknote+json';
    case 'ipynb':
      return 'application/x-ipynb+json';
    case 'py':
      return 'text/x-python';
    case 'glb':
      return 'model/gltf-binary';
    case 'gltf':
      return 'model/gltf+json';
    case 'stl':
      return 'model/stl';
    case 'obj':
      return 'model/obj';
    case 'swf':
      return 'application/x-shockwave-flash';
    case 'sqlite':
    case 'sqlite3':
    case 'db':
      return 'application/x-sqlite3';
    case 'enc':
      return 'application/x-aether-encrypted';
    case 'html':
    case 'htm':
      return 'text/html';
    case 'css':
      return 'text/css';
    case 'png':
      return 'image/png';
    case 'jpg':
    case 'jpeg':
      return 'image/jpeg';
    case 'webp':
      return 'image/webp';
    case 'gif':
      return 'image/gif';
    case 'svg':
      return 'image/svg+xml';
    case 'mp3':
      return 'audio/mpeg';
    case 'wav':
      return 'audio/wav';
    case 'ogg':
      return 'audio/ogg';
    case 'mp4':
    case 'webm':
      return 'video/mp4';
    case 'ttf':
      return 'font/ttf';
    case 'otf':
      return 'font/otf';
    case 'woff':
      return 'font/woff';
    case 'woff2':
      return 'font/woff2';
    case 'zip':
      return 'application/zip';
    default:
      return 'text/plain';
  }
}

export function isEncryptedNode(node: VfsNode): boolean {
  if (node.type !== 'file') return false;
  return (
    node.mimeType === 'application/x-aether-encrypted' ||
    getExtension(node.name) === 'enc' ||
    isVaultContent(node.content)
  );
}

export function isImageNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  if (node.mimeType.startsWith('image/')) return true;
  return ['png', 'jpg', 'jpeg', 'webp', 'gif', 'svg'].includes(getExtension(node.name));
}

export function isFontNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  if (node.mimeType.startsWith('font/')) return true;
  return ['ttf', 'otf', 'woff', 'woff2'].includes(getExtension(node.name));
}

export function isAudioOrVideoNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  if (node.mimeType.startsWith('audio/') || node.mimeType.startsWith('video/')) return true;
  return ['mp3', 'wav', 'ogg', 'mp4', 'webm'].includes(getExtension(node.name));
}

export function isDataOrPdfNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  const ext = getExtension(node.name);
  return (
    node.mimeType === 'application/pdf' ||
    node.mimeType === 'text/csv' ||
    ['pdf', 'csv', 'tsv'].includes(ext)
  );
}

export function isHwpNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  const ext = getExtension(node.name);
  return (
    ['hwp', 'hwpx', 'hml'].includes(ext) ||
    node.mimeType === 'application/x-hwp' ||
    node.mimeType === 'application/hwp+zip' ||
    node.mimeType === 'application/haansofthwp'
  );
}

export function isDocxNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  return (
    getExtension(node.name) === 'docx' ||
    node.mimeType === 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'
  );
}

export function isXlsxNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  return (
    getExtension(node.name) === 'xlsx' ||
    node.mimeType === 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
}

export function isPptxNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  return (
    getExtension(node.name) === 'pptx' ||
    node.mimeType === 'application/vnd.openxmlformats-officedocument.presentationml.presentation'
  );
}

export function isOfficeNode(node: VfsNode): boolean {
  return isDocxNode(node) || isXlsxNode(node) || isPptxNode(node);
}

export function isExcalidrawNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  return getExtension(node.name) === 'excalidraw' || node.mimeType === 'application/vnd.excalidraw+json';
}

export function isBlockNoteNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  return getExtension(node.name) === 'bnote' || node.mimeType === 'application/vnd.aether.blocknote+json';
}

export function isSwfNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  return getExtension(node.name) === 'swf' || node.mimeType === 'application/x-shockwave-flash';
}

export function isSqliteNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  const ext = getExtension(node.name);
  return ['sqlite', 'sqlite3', 'db'].includes(ext) || node.mimeType === 'application/x-sqlite3';
}

export function isNotebookNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  return getExtension(node.name) === 'ipynb' || node.mimeType === 'application/x-ipynb+json';
}

export function is3dModelNode(node: VfsNode): boolean {
  if (node.type !== 'file' || isEncryptedNode(node)) return false;
  return ['glb', 'gltf', 'stl', 'obj'].includes(getExtension(node.name)) || node.mimeType.startsWith('model/');
}

export function getAssociatedApp(node: VfsNode): AppId {
  if (node.type === 'folder') return 'files';
  if (isFontNode(node)) return 'settings';
  if (isNotebookNode(node)) return 'python';
  if (is3dModelNode(node)) return 'viewer3d';
  if (isHwpNode(node)) return 'hwp';
  if (isDocxNode(node)) return 'word';
  if (isXlsxNode(node)) return 'excel';
  if (isPptxNode(node)) return 'powerpoint';
  if (isExcalidrawNode(node)) return 'excalidraw';
  if (isBlockNoteNode(node)) return 'blocknote';
  if (isSwfNode(node)) return 'ruffle';
  if (isSqliteNode(node)) return 'sqlite';
  if (isImageNode(node) || isAudioOrVideoNode(node)) return 'media';
  if (isDataOrPdfNode(node)) return 'viewer';
  return 'editor';
}

export function formatBytes(bytes: number): string {
  if (bytes === 0) return '0 B';
  const units = ['B', 'KB', 'MB', 'GB'];
  const idx = Math.min(units.length - 1, Math.floor(Math.log(bytes) / Math.log(1024)));
  const val = bytes / Math.pow(1024, idx);
  return `${val < 10 && idx > 0 ? val.toFixed(1) : Math.round(val)} ${units[idx]}`;
}
