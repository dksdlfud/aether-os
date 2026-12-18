import { openDB, type DBSchema, type IDBPDatabase } from 'idb';
import JSZip from 'jszip';
import type {
  DesktopWidgetsConfig,
  KanbanCard,
  ShellModePreference,
  VfsNode,
} from '../types';
import { generateAmbientWavDataUrl } from './audioSynth';
import { getBaseName, getParentPath, guessMimeType, joinPath, normalizePath } from './pathUtils';

interface PersonalOsDB extends DBSchema {
  vfs_nodes: {
    key: string;
    value: VfsNode;
    indexes: {
      'by-parent': string;
    };
  };
}

const DB_NAME = 'aether-personal-os-v1';
const DB_VERSION = 1;

let dbPromise: Promise<IDBPDatabase<PersonalOsDB>> | null = null;

export function getVfsDb(): Promise<IDBPDatabase<PersonalOsDB>> {
  if (!dbPromise) {
    dbPromise = openDB<PersonalOsDB>(DB_NAME, DB_VERSION, {
      upgrade(db) {
        if (!db.objectStoreNames.contains('vfs_nodes')) {
          const store = db.createObjectStore('vfs_nodes', { keyPath: 'path' });
          store.createIndex('by-parent', 'parentPath');
        }
      },
    });
  }
  return dbPromise;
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

function makeFile(path: string, content: string, now: number, mimeOverride?: string): VfsNode {
  const norm = normalizePath(path);
  const name = getBaseName(norm);
  return {
    path: norm,
    name,
    parentPath: getParentPath(norm),
    type: 'file',
    mimeType: mimeOverride ?? guessMimeType(name),
    size: new Blob([content]).size,
    content,
    createdAt: now,
    updatedAt: now,
  };
}

export async function createDefaultSeedNodes(): Promise<VfsNode[]> {
  const now = Date.now();
  const welcomeMd = `# AetherOS에 오신 것을 환영합니다

별도 백엔드 서버 없이 **100% 브라우저 내부 가상 파일 시스템(IndexedDB)** 으로 동작하는 나만의 개인용 웹 데스크톱입니다.

## 핵심 기능 둘러보기

1. **창 관리자 (Window Manager)**
   - 타이틀바 드래그 이동 및 **8방향 크기 조절**
   - 화면 좌·우·상단 가장자리로 창을 끌면 **Aero Snap 화면 분할** 작동
   - 타이틀바 더블클릭으로 최대화 / 복원 전환

2. **Spotlight 빠른 실행 (\`Ctrl + K\` 또는 \`⌘ + K\`)**
   - 앱 즉시 실행, VFS 전체 파일 실시간 검색
   - 수식 즉시 계산 지원 (예: \`= 1280 * 0.85\`)

3. **가상 파일 시스템 (VFS) & 로컬 연동**
   - 내 PC의 이미지, 텍스트, 마크다운, 코드 파일을 바탕화면이나 탐색기에 **드래그 앤 드롭**하면 즉시 저장됩니다.
   - 파일 탐색기의 **[로컬 폴더 연결]** 버튼으로 실제 PC 폴더를 불러올 수 있습니다.
   - **설정 > 백업 및 복원**에서 전체 OS 파일 시스템을 \`.zip\` 파일 하나로 내보내거나 복원할 수 있습니다.

4. **가상 터미널 (Terminal)**
   - \`ls\`, \`cd\`, \`pwd\`, \`cat\`, \`mkdir\`, \`touch\`, \`echo\`, \`cp\`, \`mv\`, \`rm\`, \`tree\`, \`open\`, \`neofetch\` 명령어로 실제 VFS 파일을 조작해 보세요!
`;

  const quickMemo = `오늘의 개인 데스크톱 메모
──────────────────────────────
• Ctrl + K (또는 Cmd + K) 로 Spotlight 검색 열기
• 바탕화면 우클릭으로 새 폴더 / 새 마크다운 문서 만들기
• 터미널에서 'touch /Desktop/hello.md' 실행 시 바탕화면에 즉시 반영됨
• 설정 앱에서 배경화면 변경 및 전체 데이터 ZIP 백업 가능
`;

  const demoJs = `// AetherOS Script Sandbox Sample
const systemSpecs = {
  os: 'AetherOS Personal Desktop',
  storage: 'IndexedDB Persistent VFS',
  zeroBackend: true,
  apps: ['Files', 'CodePad', 'Terminal', 'Media Studio', 'Notes', 'Calculator', 'Settings'],
};

function greetUser(name = '사용자') {
  const hour = new Date().getHours();
  const period = hour < 12 ? '좋은 아침입니다' : hour < 18 ? '좋은 오후입니다' : '편안한 저녁입니다';
  return \`\${period}, \${name}님! (\${systemSpecs.os})\`;
}

console.log(greetUser());
`;

  const sysJson = JSON.stringify(
    {
      osName: 'AetherOS',
      version: '1.0.0',
      architecture: 'Zero-Backend Client VFS',
      features: {
        aeroSnap: true,
        indexedDbPersistence: true,
        zipBackupRestore: true,
        localFolderImport: true,
      },
    },
    null,
    2
  );

  const roadmapMd = `# 개인 워크스페이스 로드맵

- [x] IndexedDB 영구 가상 파일 시스템 구축
- [x] 8방향 리사이즈 & Aero Snap 창 관리자
- [x] CodeMirror 6 기반 코드 & 마크다운 분할 프리뷰 에디터
- [x] VFS 실시간 연동 가상 셸 터미널
- [x] ZIP 전체 시스템 백업 및 복원
`;

  const sampleHtml = `<!DOCTYPE html>
<html lang="ko">
<head>
  <meta charset="UTF-8" />
  <title>Mini Card Preview</title>
  <style>
    body {
      font-family: system-ui, sans-serif;
      background: #0f172a;
      color: #f8fafc;
      display: grid;
      place-items: center;
      min-height: 90vh;
      margin: 0;
    }
    .card {
      padding: 24px 32px;
      border-radius: 16px;
      background: rgba(255,255,255,0.06);
      border: 1px solid rgba(255,255,255,0.14);
    }
  </style>
</head>
<body>
  <div class="card">
    <h2>AetherOS HTML Preview</h2>
    <p>CodePad 에디터에서 HTML과 Markdown을 실시간 미리보기로 확인할 수 있습니다.</p>
  </div>
</body>
</html>
`;

  const sampleCsv = `항목,카테고리,예산(원),실제지출(원),상태
클라우드 도메인 유지,인프라,22000,22000,완료
기계식 키보드 스위치,장비,65000,58000,완료
기술 서적 구독,자기계발,45000,45000,진행중
모니터 암 업그레이드,장비,89000,0,예정
홈카페 원두 구매,생활,32000,29500,완료`;

  const ambientChord1 = generateAmbientWavDataUrl([261.63, 329.63, 392.0, 523.25], 4.5);
  const ambientChord2 = generateAmbientWavDataUrl([220.0, 293.66, 369.99, 440.0], 4.5);

  return [
    makeFolder('/', now),
    makeFolder('/Desktop', now),
    makeFolder('/Documents', now),
    makeFolder('/Pictures', now),
    makeFolder('/Music', now),
    makeFolder('/Downloads', now),
    makeFolder('/Trash', now),

    makeFile('/Desktop/시작 가이드.md', welcomeMd, now, 'text/markdown'),
    makeFile('/Desktop/빠른 메모.txt', quickMemo, now, 'text/plain'),
    makeFile('/Desktop/demo-script.js', demoJs, now, 'application/javascript'),

    makeFile('/Documents/워크스페이스 로드맵.md', roadmapMd, now, 'text/markdown'),
    makeFile('/Documents/예산-및-지출내역.csv', sampleCsv, now, 'text/csv'),
    makeFile('/Documents/system-config.json', sysJson, now, 'application/json'),
    makeFile('/Documents/preview-card.html', sampleHtml, now, 'text/html'),

    makeFile('/Pictures/Alpine-Fjord.jpg', `${import.meta.env.BASE_URL}wallpapers/alpine-fjord.jpg`, now, 'image/jpeg'),
    makeFile('/Pictures/Coastal-Mist.jpg', `${import.meta.env.BASE_URL}wallpapers/coastal-mist.jpg`, now, 'image/jpeg'),
    makeFile('/Pictures/Desert-Dunes.jpg', `${import.meta.env.BASE_URL}wallpapers/desert-dunes.jpg`, now, 'image/jpeg'),

    makeFile('/Music/Morning-Horizon.wav', ambientChord1, now, 'audio/wav'),
    makeFile('/Music/Deep-Focus-Chime.wav', ambientChord2, now, 'audio/wav'),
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
