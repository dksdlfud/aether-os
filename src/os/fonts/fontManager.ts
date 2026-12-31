import { useVfsStore } from '../store/useVfsStore';
import type { VfsNode } from '../types';
import { getExtension, guessMimeType, isFontNode } from '../vfs/pathUtils';

export const FONTS_DIR = '/Fonts';

export const DEFAULT_SANS_STACK =
  "-apple-system, BlinkMacSystemFont, 'SF Pro Display', 'SF Pro Text', 'Apple SD Gothic Neo', 'Pretendard Variable', 'Pretendard', 'Noto Sans KR', system-ui, sans-serif";

export const DEFAULT_MONO_STACK =
  "'SF Mono', 'JetBrains Mono', ui-monospace, Menlo, Monaco, Consolas, monospace";

export interface InstalledFontInfo {
  path: string;
  fileName: string;
  family: string;
  format: 'TTF' | 'OTF' | 'WOFF' | 'WOFF2';
  size: number;
  updatedAt: number;
}

interface LoadedFaceRecord {
  family: string;
  updatedAt: number;
  face: FontFace;
}

const loadedFaces = new Map<string, LoadedFaceRecord>();

export function parseFontFamilyFromFilename(fileName: string): string {
  const stem = fileName.replace(/\.(ttf|otf|woff2?)$/i, '').trim();
  const sanitized = stem.replace(/["'\\]/g, '').trim();
  return sanitized || 'CustomFont';
}

export function getFontFormatBadge(fileName: string): InstalledFontInfo['format'] {
  const ext = getExtension(fileName);
  if (ext === 'otf') return 'OTF';
  if (ext === 'woff2') return 'WOFF2';
  if (ext === 'woff') return 'WOFF';
  return 'TTF';
}

export function isSupportedFontFilename(fileName: string): boolean {
  return ['ttf', 'otf', 'woff', 'woff2'].includes(getExtension(fileName));
}

function formatCssFontFamily(customFamily: string, fallbackStack: string): string {
  const clean = customFamily.trim().replace(/["\\]/g, '');
  if (!clean) return fallbackStack;
  return `"${clean}", ${fallbackStack}`;
}

/**
 * Applies the selected OS UI font and monospace font live across the entire desktop.
 */
export function applyOsFonts(systemFont: string, monoFont: string): void {
  if (typeof document === 'undefined') return;
  const rootStyle = document.documentElement.style;
  rootStyle.setProperty('--font-sans', formatCssFontFamily(systemFont, DEFAULT_SANS_STACK));
  rootStyle.setProperty('--font-mono', formatCssFontFamily(monoFont, DEFAULT_MONO_STACK));
}

/**
 * Extracts all installed custom font descriptors from the current VFS node map.
 */
export function listInstalledFonts(nodes: Record<string, VfsNode>): InstalledFontInfo[] {
  return Object.values(nodes)
    .filter((n) => n.parentPath === FONTS_DIR && isFontNode(n))
    .map((n) => ({
      path: n.path,
      fileName: n.name,
      family: parseFontFamilyFromFilename(n.name),
      format: getFontFormatBadge(n.name),
      size: n.size || 0,
      updatedAt: n.updatedAt,
    }))
    .sort((a, b) => a.family.localeCompare(b.family, 'ko'));
}

/**
 * Synchronizes every `.ttf`/`.otf`/`.woff`/`.woff2` font file inside VFS `/Fonts`
 * with the browser's `document.fonts` FontFaceSet (loading new/updated faces and
 * cleanly unloading deleted ones).
 */
export async function syncVfsFontsToDocument(
  nodes: Record<string, VfsNode>
): Promise<InstalledFontInfo[]> {
  const installed = listInstalledFonts(nodes);
  if (typeof window === 'undefined' || typeof FontFace === 'undefined' || !document.fonts) {
    return installed;
  }

  const activePaths = new Set(installed.map((f) => f.path));

  // Unload removed fonts
  for (const [path, record] of loadedFaces.entries()) {
    if (!activePaths.has(path)) {
      try {
        document.fonts.delete(record.face);
      } catch {
        // Ignore browser FontFaceSet edge cases
      }
      loadedFaces.delete(path);
    }
  }

  // Register newly added or updated fonts
  await Promise.all(
    installed.map(async (info) => {
      const node = nodes[info.path];
      if (!node?.content) return;
      const existing = loadedFaces.get(info.path);
      if (existing && existing.updatedAt === info.updatedAt) return;

      if (existing) {
        try {
          document.fonts.delete(existing.face);
        } catch {
          // Ignore
        }
        loadedFaces.delete(info.path);
      }

      try {
        const src = node.content.startsWith('data:')
          ? `url("${node.content}")`
          : `url("data:${guessMimeType(info.fileName)};base64,${node.content}")`;
        const face = new FontFace(info.family, src, { display: 'swap' });
        const loaded = await face.load();
        document.fonts.add(loaded);
        loadedFaces.set(info.path, {
          family: info.family,
          updatedAt: info.updatedAt,
          face: loaded,
        });
      } catch {
        // Skip invalid/corrupt font payloads gracefully
      }
    })
  );

  return installed;
}

function readFileAsDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error ?? new Error('폰트 파일을 읽을 수 없습니다.'));
    reader.readAsDataURL(file);
  });
}

/**
 * Validates, registers via FontFace API, and saves a user-uploaded `.ttf`/`.otf`/`.woff`/`.woff2`
 * file into VFS `/Fonts` so it persists in IndexedDB and syncs automatically to Google Drive.
 */
export async function installFontFileToVfs(file: File): Promise<InstalledFontInfo> {
  if (!isSupportedFontFilename(file.name)) {
    throw new Error('지원하지 않는 형식입니다. .ttf, .otf, .woff, .woff2 파일만 추가할 수 있습니다.');
  }

  const dataUrl = await readFileAsDataUrl(file);
  const vfs = useVfsStore.getState();

  // Ensure /Fonts folder exists
  if (!vfs.exists(FONTS_DIR)) {
    await vfs.createFolder('/', 'Fonts');
  }

  const targetPath = vfs.getUniquePath(FONTS_DIR, file.name);
  const savedName = targetPath.slice(FONTS_DIR.length + 1);
  const family = parseFontFamilyFromFilename(savedName);

  // Verify the font actually parses in the browser before storing
  if (typeof FontFace !== 'undefined') {
    const testFace = new FontFace(family, `url("${dataUrl}")`, { display: 'swap' });
    const loaded = await testFace.load();
    document.fonts.add(loaded);
    const mime = guessMimeType(savedName);
    const node = await vfs.writeFile(targetPath, dataUrl, mime);
    loadedFaces.set(node.path, {
      family,
      updatedAt: node.updatedAt,
      face: loaded,
    });
    return {
      path: node.path,
      fileName: node.name,
      family,
      format: getFontFormatBadge(node.name),
      size: node.size,
      updatedAt: node.updatedAt,
    };
  }

  const node = await vfs.writeFile(targetPath, dataUrl, guessMimeType(savedName));
  return {
    path: node.path,
    fileName: node.name,
    family,
    format: getFontFormatBadge(node.name),
    size: node.size,
    updatedAt: node.updatedAt,
  };
}

export const OFFICE_DEFAULT_FONT_FAMILIES: readonly string[] = [
  'Noto Sans KR',
  'Malgun Gothic',
  'Arial',
  'Calibri',
  'Cambria',
  'Times New Roman',
  'Georgia',
  'Verdana',
  'Tahoma',
  'Trebuchet MS',
  'Courier New',
  'Garamond',
];

export interface BetterOfficeFontDef {
  family: string;
  data: Uint8Array;
}

export function decodeBase64DataUrlToBytes(content: string): Uint8Array | null {
  try {
    const commaIdx = content.indexOf(',');
    const b64 = commaIdx >= 0 ? content.slice(commaIdx + 1) : content;
    const bin = atob(b64);
    const bytes = new Uint8Array(bin.length);
    for (let i = 0; i < bin.length; i++) {
      bytes[i] = bin.charCodeAt(i);
    }
    return bytes;
  } catch {
    return null;
  }
}

export interface BetterOfficeFontBundle {
  fonts: BetterOfficeFontDef[];
  fontFamilies: string[] | undefined;
  fontKey: string;
}

/**
 * Builds BetterOffice-compatible `fonts` (raw TTF/OTF/WOFF2 bytes) and
 * `fontFamilies` dropdown entries from all user fonts installed in VFS `/Fonts`.
 */
export function buildBetterOfficeFonts(nodes: Record<string, VfsNode>): BetterOfficeFontBundle {
  const installed = listInstalledFonts(nodes);
  if (installed.length === 0) {
    return { fonts: [], fontFamilies: undefined, fontKey: 'default' };
  }

  const fonts: BetterOfficeFontDef[] = [];
  const customFamilies: string[] = [];

  for (const info of installed) {
    const node = nodes[info.path];
    if (!node?.content) continue;
    const bytes = decodeBase64DataUrlToBytes(node.content);
    if (!bytes || bytes.byteLength === 0) continue;
    fonts.push({ family: info.family, data: bytes });
    if (!customFamilies.includes(info.family)) {
      customFamilies.push(info.family);
    }
  }

  if (fonts.length === 0) {
    return { fonts: [], fontFamilies: undefined, fontKey: 'default' };
  }

  const fontFamilies = [
    ...customFamilies,
    ...OFFICE_DEFAULT_FONT_FAMILIES.filter((f) => !customFamilies.includes(f)),
  ];
  const fontKey = installed.map((f) => `${f.family}:${f.updatedAt}`).join('|');

  return { fonts, fontFamilies, fontKey };
}

let cachedOfficeFontsVersion = -1;
let cachedOfficeFontsBundle: BetterOfficeFontBundle | null = null;

/**
 * Shared memoized cache for BetterOffice font buffers keyed by `fontsVersion`.
 * Avoids re-decoding Base64 TTF/OTF payloads across Word, Excel, and PowerPoint.
 */
export function getCachedBetterOfficeFonts(
  fontsVersion: number,
  nodes: Record<string, VfsNode>
): BetterOfficeFontBundle {
  if (cachedOfficeFontsBundle && cachedOfficeFontsVersion === fontsVersion) {
    return cachedOfficeFontsBundle;
  }
  cachedOfficeFontsBundle = buildBetterOfficeFonts(nodes);
  cachedOfficeFontsVersion = fontsVersion;
  return cachedOfficeFontsBundle;
}
