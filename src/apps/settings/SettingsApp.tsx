import {
  ArchiveRestore,
  Check,
  Cloud,
  CloudCheck,
  CloudDownload,
  CloudOff,
  CloudUpload,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  HardDrive,
  History,
  Image as ImageIcon,
  Lock,
  Palette,
  RefreshCw,
  RotateCcw,
  Trash2,
  Type,
  Upload,
  User,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useShallow } from 'zustand/react/shallow';
import {
  FONTS_DIR,
  installFontFileToVfs,
  listInstalledFonts,
} from '../../os/fonts/fontManager';
import { WALLPAPER_PRESETS } from '../../os/registry/apps';
import { useDriveSyncStore } from '../../os/store/useDriveSyncStore';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { AccentName, DockSize, WindowInstance } from '../../os/types';
import {
  deleteLocalSnapshot,
  listLocalSnapshots,
  saveLocalSnapshot,
  type SnapshotReason,
  type VfsSnapshotRecord,
} from '../../os/vfs/db';
import { formatBytes } from '../../os/vfs/pathUtils';

const ACCENT_OPTIONS: { id: AccentName; label: string; color: string }[] = [
  { id: 'ocean', label: '오션 블루', color: 'hsl(203, 92%, 47%)' },
  { id: 'emerald', label: '에메랄드', color: 'hsl(162, 76%, 39%)' },
  { id: 'amber', label: '앰버 골드', color: 'hsl(36, 90%, 46%)' },
  { id: 'coral', label: '코랄 테라코타', color: 'hsl(10, 82%, 56%)' },
  { id: 'slate', label: '스틸 슬레이트', color: 'hsl(212, 28%, 48%)' },
];

type SettingsTab = 'appearance' | 'wallpaper' | 'fonts' | 'security' | 'sync' | 'backup';

const VALID_TABS: SettingsTab[] = ['appearance', 'wallpaper', 'fonts', 'security', 'sync', 'backup'];

export function SettingsApp({ win }: { win?: WindowInstance }) {
  const sys = useSystemStore(
    useShallow((s) => ({
      theme: s.theme,
      accent: s.accent,
      wallpaper: s.wallpaper,
      dockSize: s.dockSize,
      glassBlur: s.glassBlur,
      soundEnabled: s.soundEnabled,
      username: s.username,
      lockPasscode: s.lockPasscode,
      shellMode: s.shellMode,
      systemFont: s.systemFont,
      monoFont: s.monoFont,
      widgets: s.widgets,
      setTheme: s.setTheme,
      setAccent: s.setAccent,
      setWallpaper: s.setWallpaper,
      setDockSize: s.setDockSize,
      setGlassBlur: s.setGlassBlur,
      setSoundEnabled: s.setSoundEnabled,
      setUsername: s.setUsername,
      setLockPasscode: s.setLockPasscode,
      setShellMode: s.setShellMode,
      setSystemFont: s.setSystemFont,
      setMonoFont: s.setMonoFont,
      lockScreen: s.lockScreen,
      updateWidgets: s.updateWidgets,
      notify: s.notify,
    }))
  );
  const vfs = useVfsStore(
    useShallow((s) => ({
      nodes: s.nodes,
      fontsVersion: s.fontsVersion,
      writeFile: s.writeFile,
      deletePermanently: s.deletePermanently,
      exportFullBackupZip: s.exportFullBackupZip,
      importFullBackupZip: s.importFullBackupZip,
      factoryResetVfs: s.factoryResetVfs,
      getTotalUsedBytes: s.getTotalUsedBytes,
      openNode: s.openNode,
      trashNode: s.trashNode,
    }))
  );
  const drive = useDriveSyncStore(
    useShallow((s) => ({
      clientId: s.clientId,
      autoSync: s.autoSync,
      lastSyncedAt: s.lastSyncedAt,
      connectedEmail: s.connectedEmail,
      accessToken: s.accessToken,
      status: s.status,
      errorMessage: s.errorMessage,
      isDirty: s.isDirty,
      setClientId: s.setClientId,
      setAutoSync: s.setAutoSync,
      connect: s.connect,
      disconnect: s.disconnect,
      pushNow: s.pushNow,
      pullNow: s.pullNow,
    }))
  );
  const openApp = useWindowStore((s) => s.openApp);

  const initialTab = win?.payload?.initialTab as SettingsTab | undefined;
  const [tab, setTab] = useState<SettingsTab>(
    initialTab && VALID_TABS.includes(initialTab) ? initialTab : 'appearance'
  );
  const [confirmReset, setConfirmReset] = useState(false);
  const [clientIdDraft, setClientIdDraft] = useState(drive.clientId);

  // Custom Font Manager state
  const [fontSampleText, setFontSampleText] = useState(
    '다람쥐 헌 쳇바퀴에 타고파 · AetherOS 0123456789'
  );
  const [fontPreviewSize, setFontPreviewSize] = useState(20);
  const [isFontDragOver, setIsFontDragOver] = useState(false);
  const [uploadingFont, setUploadingFont] = useState(false);

  useEffect(() => {
    if (win?.payload?.initialTab && VALID_TABS.includes(win.payload.initialTab as SettingsTab)) {
      setTab(win.payload.initialTab as SettingsTab);
    }
  }, [win?.payload?.initialTab]);

  const wallpaperInputRef = useRef<HTMLInputElement>(null);
  const fontInputRef = useRef<HTMLInputElement>(null);
  const backupZipInputRef = useRef<HTMLInputElement>(null);

  const installedFonts = useMemo(() => {
    void vfs.fontsVersion;
    return listInstalledFonts(useVfsStore.getState().nodes);
  }, [vfs.fontsVersion]);

  const handleInstallFontFiles = async (files: FileList | File[]) => {
    const list = Array.from(files);
    if (list.length === 0) return;
    setUploadingFont(true);
    let okCount = 0;
    const errors: string[] = [];

    for (const file of list) {
      try {
        await installFontFileToVfs(file);
        okCount++;
      } catch (err) {
        errors.push(`${file.name}: ${err instanceof Error ? err.message : '설치 실패'}`);
      }
    }

    setUploadingFont(false);
    if (okCount > 0) {
      sys.notify(
        '서체 추가 완료',
        `${okCount}개의 폰트가 /Fonts 폴더에 설치되었습니다.`,
        'success'
      );
    }
    if (errors.length > 0) {
      sys.notify('일부 서체 설치 실패', errors[0], 'warning');
    }
  };

  const [snapshots, setSnapshots] = useState<VfsSnapshotRecord[]>([]);
  const [snapshotBusy, setSnapshotBusy] = useState(false);

  const refreshSnapshots = useCallback(async () => {
    try {
      const list = await listLocalSnapshots();
      setSnapshots(list);
    } catch {
      // Ignore IndexedDB edge cases
    }
  }, []);

  useEffect(() => {
    if (tab === 'backup') {
      void refreshSnapshots();
    }
  }, [tab, refreshSnapshots]);

  const handleCreateManualSnapshot = async () => {
    setSnapshotBusy(true);
    try {
      await saveLocalSnapshot(
        useVfsStore.getState().nodes,
        `수동 스냅샷 (${new Date().toLocaleTimeString('ko-KR')})`,
        'manual'
      );
      await refreshSnapshots();
      sys.notify('스냅샷 생성됨', '현재 파일 시스템 상태가 로컬 타임머신에 안전하게 저장되었습니다.', 'success');
    } finally {
      setSnapshotBusy(false);
    }
  };

  const handleRestoreSnapshot = async (snap: VfsSnapshotRecord) => {
    setSnapshotBusy(true);
    try {
      const curNodes = useVfsStore.getState().nodes;
      if (Object.values(curNodes).some((n) => n.type === 'file')) {
        await saveLocalSnapshot(curNodes, '스냅샷 복원 직전 자동 백업', 'manual').catch(() => {});
      }
      await useVfsStore.getState().replaceAllNodes(snap.nodes);
      await refreshSnapshots();
      sys.notify('스냅샷 복원 완료', `'${snap.label}' 시점으로 파일 시스템을 복구했습니다.`, 'success');
    } finally {
      setSnapshotBusy(false);
    }
  };

  const handleDeleteSnapshot = async (id: string) => {
    await deleteLocalSnapshot(id);
    await refreshSnapshots();
  };

  const { fileCount, folderCount, totalBytes, storageBuckets, largestFiles } = useMemo(() => {
    const list = Object.values(vfs.nodes);
    let files = 0;
    let folders = 0;
    let bytes = 0;
    const bucketDefs = [
      { prefix: '/Documents', label: '문서', color: '#0a84ff', bytes: 0, count: 0 },
      { prefix: '/Pictures', label: '사진', color: '#30d158', bytes: 0, count: 0 },
      { prefix: '/Fonts', label: '서체', color: '#bf5af2', bytes: 0, count: 0 },
      { prefix: '/Desktop', label: '바탕화면', color: '#ff9f0a', bytes: 0, count: 0 },
      { prefix: '/Music', label: '음악', color: '#ff375f', bytes: 0, count: 0 },
      { prefix: '/Downloads', label: '다운로드', color: '#64d2ff', bytes: 0, count: 0 },
      { prefix: '/Trash', label: '휴지통', color: '#8e8e93', bytes: 0, count: 0 },
      { prefix: '__other__', label: '기타', color: '#5e5ce6', bytes: 0, count: 0 },
    ];
    const fileList: typeof list = [];

    for (const n of list) {
      if (n.type === 'folder') {
        folders++;
      } else {
        files++;
        const sz = n.size || 0;
        bytes += sz;
        fileList.push(n);
        const matched = bucketDefs.find(
          (b) => b.prefix !== '__other__' && (n.path === b.prefix || n.path.startsWith(`${b.prefix}/`))
        );
        const target = matched ?? bucketDefs[bucketDefs.length - 1];
        target.bytes += sz;
        target.count += 1;
      }
    }

    fileList.sort((a, b) => (b.size || 0) - (a.size || 0));

    return {
      fileCount: files,
      folderCount: folders,
      totalBytes: bytes,
      storageBuckets: bucketDefs.filter((b) => b.bytes > 0 || b.count > 0),
      largestFiles: fileList.slice(0, 5),
    };
  }, [vfs.nodes]);

  const snapshotReasonBadge = (reason: SnapshotReason) => {
    switch (reason) {
      case 'pre-sync-pull':
        return 'Drive 수신 전';
      case 'pre-merge':
        return '충돌 병합 전';
      case 'pre-zip-import':
        return 'ZIP 복원 전';
      case 'pre-reset':
        return '초기화 전';
      default:
        return '수동 저장';
    }
  };

  const currentOrigin = typeof window !== 'undefined' ? window.location.origin : 'https://dksdlfud.github.io';

  return (
    <div className="app-split">
      <aside className="app-sidebar" style={{ width: 204, minWidth: 184 }}>
        <div className="sidebar-section-label">시스템 환경설정</div>
        <button
          type="button"
          className={`sidebar-nav-btn ${tab === 'appearance' ? 'is-active' : ''}`}
          onClick={() => setTab('appearance')}
        >
          <Palette size={15} />
          <span>테마 및 화면</span>
        </button>
        <button
          type="button"
          className={`sidebar-nav-btn ${tab === 'wallpaper' ? 'is-active' : ''}`}
          onClick={() => setTab('wallpaper')}
        >
          <ImageIcon size={15} />
          <span>배경화면</span>
        </button>
        <button
          type="button"
          id="settings-tab-fonts"
          className={`sidebar-nav-btn ${tab === 'fonts' ? 'is-active' : ''}`}
          onClick={() => setTab('fonts')}
        >
          <Type size={15} />
          <span>서체 (폰트)</span>
        </button>
        <button
          type="button"
          className={`sidebar-nav-btn ${tab === 'security' ? 'is-active' : ''}`}
          onClick={() => setTab('security')}
        >
          <User size={15} />
          <span>프로필 및 잠금화면</span>
        </button>
        <button
          type="button"
          id="settings-tab-sync"
          className={`sidebar-nav-btn ${tab === 'sync' ? 'is-active' : ''}`}
          onClick={() => setTab('sync')}
        >
          {drive.status === 'synced' ? (
            <CloudCheck size={15} color="#34d399" />
          ) : drive.status === 'syncing' ? (
            <RefreshCw size={15} className="os-spin" color="#38bdf8" />
          ) : (
            <Cloud size={15} />
          )}
          <span>Google Drive 동기화</span>
        </button>
        <button
          type="button"
          className={`sidebar-nav-btn ${tab === 'backup' ? 'is-active' : ''}`}
          onClick={() => setTab('backup')}
        >
          <HardDrive size={15} />
          <span>저장소 및 ZIP 백업</span>
        </button>
      </aside>

      <div style={{ flex: 1, padding: 22, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 20 }}>
        {tab === 'appearance' && (
          <>
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>화면 모드 및 유리 효과</h3>
              <p style={{ margin: '0 0 14px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                작업 환경에 맞게 다크/라이트 테마와 포인트 색상을 조정합니다.
              </p>

              <div style={{ display: 'flex', gap: 10 }}>
                <button
                  type="button"
                  className={`os-btn ${sys.theme === 'dark' ? 'os-btn-primary' : ''}`}
                  style={{ height: 38, padding: '0 18px' }}
                  onClick={() => sys.setTheme('dark')}
                >
                  다크 테마
                </button>
                <button
                  type="button"
                  className={`os-btn ${sys.theme === 'light' ? 'os-btn-primary' : ''}`}
                  style={{ height: 38, padding: '0 18px' }}
                  onClick={() => sys.setTheme('light')}
                >
                  라이트 테마
                </button>
              </div>
            </div>

            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>시스템 포인트 색상</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                {ACCENT_OPTIONS.map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => sys.setAccent(opt.id)}
                    className="os-btn"
                    style={{
                      height: 36,
                      borderColor: sys.accent === opt.id ? opt.color : undefined,
                      background: sys.accent === opt.id ? 'var(--surface-panel-active)' : undefined,
                    }}
                  >
                    <span
                      style={{
                        width: 13,
                        height: 13,
                        borderRadius: '50%',
                        background: opt.color,
                      }}
                    />
                    <span>{opt.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>Dock 크기 및 인터페이스</div>
              <div style={{ display: 'flex', gap: 8, marginBottom: 12 }}>
                {(['compact', 'normal', 'large'] as DockSize[]).map((sz) => (
                  <button
                    key={sz}
                    type="button"
                    className={`os-btn ${sys.dockSize === sz ? 'os-btn-primary' : ''}`}
                    onClick={() => sys.setDockSize(sz)}
                  >
                    {sz === 'compact' ? '작게' : sz === 'normal' ? '기본' : '크게'}
                  </button>
                ))}
              </div>

              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className={`os-btn ${sys.glassBlur ? 'os-btn-primary' : ''}`}
                  onClick={() => sys.setGlassBlur(!sys.glassBlur)}
                >
                  반투명 유리 블러: {sys.glassBlur ? '켜짐' : '꺼짐'}
                </button>
                <button
                  type="button"
                  className={`os-btn ${sys.soundEnabled ? 'os-btn-primary' : ''}`}
                  onClick={() => sys.setSoundEnabled(!sys.soundEnabled)}
                >
                  시스템 효과음: {sys.soundEnabled ? '켜짐' : '꺼짐'}
                </button>
              </div>
            </div>

            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>바탕화면 위젯</div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                <button
                  type="button"
                  className={`os-btn ${sys.widgets.showClock ? 'os-btn-primary' : ''}`}
                  onClick={() => sys.updateWidgets({ showClock: !sys.widgets.showClock })}
                >
                  시스템 시계 위젯
                </button>
                <button
                  type="button"
                  className={`os-btn ${sys.widgets.showPomodoro ? 'os-btn-primary' : ''}`}
                  onClick={() => sys.updateWidgets({ showPomodoro: !sys.widgets.showPomodoro })}
                >
                  뽀모도로 집중 타이머
                </button>
                <button
                  type="button"
                  className={`os-btn ${sys.widgets.showTodo ? 'os-btn-primary' : ''}`}
                  onClick={() => sys.updateWidgets({ showTodo: !sys.widgets.showTodo })}
                >
                  오늘의 빠른 할 일
                </button>
              </div>
            </div>

            <div>
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 10 }}>
                기기별 화면 레이아웃 모드 (모바일 반응형 지원)
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
                {(
                  [
                    ['auto', '자동 감지 (768px 미만 모바일 전환)'],
                    ['desktop', '항상 데스크톱 창 모드'],
                    ['mobile', '항상 모바일/태블릿 런처 모드'],
                  ] as const
                ).map(([modeKey, label]) => (
                  <button
                    key={modeKey}
                    type="button"
                    className={`os-btn ${sys.shellMode === modeKey ? 'os-btn-primary' : ''}`}
                    onClick={() => sys.setShellMode(modeKey)}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </>
        )}

        {tab === 'wallpaper' && (
          <>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div>
                <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>바탕화면 배경</h3>
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  고해상도 기본 배경화면을 선택하거나 내 컴퓨터의 이미지를 직접 업로드하세요.
                </p>
              </div>
              <button
                type="button"
                className="os-btn os-btn-primary"
                onClick={() => wallpaperInputRef.current?.click()}
              >
                <Upload size={13.5} />
                <span>내 이미지 업로드</span>
              </button>
              <input
                ref={wallpaperInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    const dataUrl = String(reader.result);
                    sys.setWallpaper(dataUrl);
                    void vfs.writeFile(`/Pictures/${file.name}`, dataUrl, file.type);
                    sys.notify('배경화면 업로드 완료', `'${file.name}' 배경화면이 적용되었습니다.`, 'success');
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(190px, 1fr))',
                gap: 12,
              }}
            >
              {WALLPAPER_PRESETS.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => sys.setWallpaper(wp.url)}
                  style={{
                    padding: 0,
                    borderRadius: 12,
                    overflow: 'hidden',
                    border:
                      sys.wallpaper === wp.url
                        ? '2.5px solid var(--accent)'
                        : '1px solid var(--border-subtle)',
                    background: 'var(--surface-panel)',
                    cursor: 'pointer',
                    textAlign: 'left',
                  }}
                >
                  <div
                    style={{
                      height: 112,
                      backgroundImage: `url(${wp.url})`,
                      backgroundSize: 'cover',
                      backgroundPosition: 'center',
                    }}
                  />
                  <div style={{ padding: '8px 10px', fontSize: 12.5, fontWeight: 600, color: 'var(--text-primary)' }}>
                    {wp.name}
                  </div>
                </button>
              ))}
            </div>
          </>
        )}

        {tab === 'fonts' && (
          <>
            <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', gap: 12 }}>
              <div>
                <h3 style={{ margin: '0 0 4px', fontSize: 16 }}>서체 (폰트) 관리</h3>
                <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)' }}>
                  개인 <code>.ttf</code>, <code>.otf</code>, <code>.woff2</code> 폰트를 직접 추가해 시스템 UI 또는 코드·터미널 폰트로 적용할 수 있습니다.
                </p>
              </div>
              <div style={{ display: 'flex', gap: 8, flexShrink: 0 }}>
                <button
                  type="button"
                  className="os-btn"
                  onClick={() => openApp('files', { initialDir: FONTS_DIR }, '파일 탐색기 — Fonts')}
                >
                  <FolderOpen size={13.5} />
                  <span>/Fonts 열기</span>
                </button>
                <button
                  type="button"
                  id="btn-upload-font"
                  className="os-btn os-btn-primary"
                  disabled={uploadingFont}
                  onClick={() => fontInputRef.current?.click()}
                >
                  <Upload size={13.5} />
                  <span>{uploadingFont ? '설치 중...' : '폰트 파일 추가'}</span>
                </button>
                <input
                  ref={fontInputRef}
                  id="input-upload-font"
                  type="file"
                  accept=".ttf,.otf,.woff,.woff2"
                  multiple
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    if (e.target.files && e.target.files.length > 0) {
                      void handleInstallFontFiles(e.target.files);
                      e.target.value = '';
                    }
                  }}
                />
              </div>
            </div>

            {/* Active System / Mono Font Cards */}
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, minmax(0, 1fr))', gap: 10 }}>
              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'var(--surface-panel)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>
                  현재 시스템 UI 폰트
                </div>
                <div
                  id="active-system-font-label"
                  style={{ fontSize: 15, fontWeight: 600, color: 'var(--text-primary)' }}
                >
                  {sys.systemFont || 'macOS 기본 서체 (SF Pro / Apple SD)'}
                </div>
                {sys.systemFont && (
                  <button
                    type="button"
                    className="os-btn"
                    style={{ alignSelf: 'flex-start', height: 26, fontSize: 11.5 }}
                    onClick={() => {
                      sys.setSystemFont('');
                      sys.notify('기본 서체 복원', '시스템 UI 폰트를 기본 서체로 되돌렸습니다.', 'info');
                    }}
                  >
                    <RotateCcw size={12} />
                    <span>기본 서체로 복원</span>
                  </button>
                )}
              </div>

              <div
                style={{
                  padding: '12px 14px',
                  borderRadius: 10,
                  background: 'var(--surface-panel)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-muted)' }}>
                  현재 고정폭 코드 · 터미널 폰트
                </div>
                <div
                  id="active-mono-font-label"
                  style={{
                    fontSize: 15,
                    fontWeight: 600,
                    color: 'var(--text-primary)',
                    fontFamily: 'var(--font-mono)',
                  }}
                >
                  {sys.monoFont || 'SF Mono / JetBrains Mono'}
                </div>
                {sys.monoFont && (
                  <button
                    type="button"
                    className="os-btn"
                    style={{ alignSelf: 'flex-start', height: 26, fontSize: 11.5 }}
                    onClick={() => {
                      sys.setMonoFont('');
                      sys.notify('기본 코드 서체 복원', '고정폭 코드 폰트를 기본 서체로 되돌렸습니다.', 'info');
                    }}
                  >
                    <RotateCcw size={12} />
                    <span>기본 서체로 복원</span>
                  </button>
                )}
              </div>
            </div>

            {/* Drag & Drop Upload Zone */}
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setIsFontDragOver(true);
              }}
              onDragLeave={() => setIsFontDragOver(false)}
              onDrop={(e) => {
                e.preventDefault();
                setIsFontDragOver(false);
                if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
                  void handleInstallFontFiles(e.dataTransfer.files);
                }
              }}
              onClick={() => fontInputRef.current?.click()}
              style={{
                padding: '18px 16px',
                borderRadius: 10,
                border: `1.5px dashed ${isFontDragOver ? 'var(--accent)' : 'var(--border-strong)'}`,
                background: isFontDragOver ? 'var(--accent-soft)' : 'var(--surface-panel)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                cursor: 'pointer',
                transition: 'border-color 0.14s ease, background 0.14s ease',
              }}
            >
              <Upload size={18} color="var(--accent)" />
              <div style={{ fontSize: 12.5 }}>
                <strong style={{ color: 'var(--text-primary)' }}>
                  여기에 .ttf / .otf / .woff2 폰트 파일을 끌어다 놓거나 클릭하세요
                </strong>
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                  설치된 폰트는 <code>/Fonts</code> 폴더에 영구 저장되며 Google Drive 동기화에도 자동 포함됩니다.
                </div>
              </div>
            </div>

            {/* Live Preview Controls */}
            <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
              <input
                className="os-input"
                style={{ flex: 1, minWidth: 220 }}
                value={fontSampleText}
                onChange={(e) => setFontSampleText(e.target.value)}
                placeholder="미리보기 문구를 입력하세요..."
              />
              <label
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 8,
                  fontSize: 12,
                  color: 'var(--text-secondary)',
                }}
              >
                <span>크기 {fontPreviewSize}px</span>
                <input
                  type="range"
                  min={13}
                  max={36}
                  value={fontPreviewSize}
                  onChange={(e) => setFontPreviewSize(Number(e.target.value))}
                />
              </label>
            </div>

            {/* Installed User Fonts List */}
            <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <div style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                설치된 사용자 서체 ({installedFonts.length})
              </div>

              {installedFonts.length === 0 ? (
                <div
                  style={{
                    padding: '24px 16px',
                    borderRadius: 10,
                    background: 'var(--surface-panel)',
                    border: '1px solid var(--border-subtle)',
                    textAlign: 'center',
                    fontSize: 12.5,
                    color: 'var(--text-secondary)',
                  }}
                >
                  아직 추가된 개인 서체가 없습니다. 위에서 <code>.ttf</code> 또는 <code>.otf</code> 파일을 추가해 보세요.
                </div>
              ) : (
                installedFonts.map((font) => {
                  const isUiActive = sys.systemFont === font.family;
                  const isMonoActive = sys.monoFont === font.family;
                  return (
                    <div
                      key={font.path}
                      className="font-item-card"
                      style={{
                        padding: '12px 14px',
                        borderRadius: 10,
                        background: 'var(--surface-panel)',
                        border: `1px solid ${isUiActive || isMonoActive ? 'var(--accent)' : 'var(--border-subtle)'}`,
                        display: 'flex',
                        flexDirection: 'column',
                        gap: 8,
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, flexWrap: 'wrap' }}>
                        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                          <span style={{ fontSize: 13.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                            {font.family}
                          </span>
                          <span
                            style={{
                              fontSize: 10.5,
                              fontWeight: 700,
                              padding: '2px 6px',
                              borderRadius: 5,
                              background: 'var(--accent-soft)',
                              color: 'var(--accent)',
                            }}
                          >
                            {font.format}
                          </span>
                          <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
                            {formatBytes(font.size)}
                          </span>
                        </div>

                        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                          <button
                            type="button"
                            className={`os-btn ${isUiActive ? 'os-btn-primary' : ''}`}
                            style={{ height: 28, fontSize: 11.5 }}
                            onClick={() => {
                              sys.setSystemFont(isUiActive ? '' : font.family);
                              sys.notify(
                                isUiActive ? 'UI 서체 해제' : 'UI 서체 적용됨',
                                isUiActive
                                  ? '기본 시스템 서체로 복원되었습니다.'
                                  : `'${font.family}' 서체가 전체 UI에 적용되었습니다.`,
                                'success'
                              );
                            }}
                          >
                            {isUiActive && <Check size={12} />}
                            <span>{isUiActive ? 'UI 적용 중' : 'UI 폰트 적용'}</span>
                          </button>

                          <button
                            type="button"
                            className={`os-btn ${isMonoActive ? 'os-btn-primary' : ''}`}
                            style={{ height: 28, fontSize: 11.5 }}
                            onClick={() => {
                              sys.setMonoFont(isMonoActive ? '' : font.family);
                              sys.notify(
                                isMonoActive ? '코드 서체 해제' : '코드 서체 적용됨',
                                isMonoActive
                                  ? '기본 고정폭 서체로 복원되었습니다.'
                                  : `'${font.family}' 서체가 코드·터미널에 적용되었습니다.`,
                                'success'
                              );
                            }}
                          >
                            {isMonoActive && <Check size={12} />}
                            <span>{isMonoActive ? '코드 적용 중' : '코드 폰트'}</span>
                          </button>

                          <button
                            type="button"
                            className="os-btn"
                            style={{ height: 28, padding: '0 8px', color: '#ff453a' }}
                            title="서체 삭제"
                            aria-label={`${font.family} 삭제`}
                            onClick={async () => {
                              if (sys.systemFont === font.family) sys.setSystemFont('');
                              if (sys.monoFont === font.family) sys.setMonoFont('');
                              await vfs.deletePermanently(font.path);
                              sys.notify('서체 삭제됨', `'${font.fileName}' 폰트를 제거했습니다.`, 'info');
                            }}
                          >
                            <Trash2 size={13} />
                          </button>
                        </div>
                      </div>

                      <div
                        style={{
                          padding: '10px 12px',
                          borderRadius: 7,
                          background: 'var(--surface-input)',
                          border: '1px solid var(--border-subtle)',
                          fontFamily: `"${font.family}", var(--font-sans)`,
                          fontSize: fontPreviewSize,
                          lineHeight: 1.4,
                          color: 'var(--text-primary)',
                          overflowX: 'auto',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {fontSampleText || '다람쥐 헌 쳇바퀴에 타고파 · AetherOS 0123456789'}
                      </div>
                    </div>
                  );
                })
              )}
            </div>
          </>
        )}

        {tab === 'security' && (
          <>
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>워크스페이스 프로필 & 로컬 잠금</h3>
              <p style={{ margin: '0 0 16px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                상단바와 잠금화면에 표시할 이름 및 로컬 잠금 비밀번호를 설정합니다.
              </p>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 14, maxWidth: 340 }}>
                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span>표시 이름</span>
                  <input
                    className="os-input"
                    value={sys.username}
                    onChange={(e) => sys.setUsername(e.target.value)}
                  />
                </label>

                <label style={{ display: 'flex', flexDirection: 'column', gap: 6, fontSize: 12.5, fontWeight: 600 }}>
                  <span>잠금화면 비밀번호 (비워두면 클릭만으로 해제)</span>
                  <input
                    type="password"
                    className="os-input"
                    placeholder="비밀번호 설정 안 됨"
                    value={sys.lockPasscode}
                    onChange={(e) => sys.setLockPasscode(e.target.value)}
                  />
                </label>

                <button
                  type="button"
                  className="os-btn os-btn-primary"
                  style={{ alignSelf: 'flex-start', height: 34 }}
                  onClick={() => sys.lockScreen()}
                >
                  <Lock size={13.5} />
                  <span>지금 화면 잠그기</span>
                </button>
              </div>
            </div>
          </>
        )}

        {tab === 'sync' && (
          <>
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>Google Drive 실시간 자동 동기화</h3>
              <p style={{ margin: '0 0 14px', fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
                별도 서버 없이 내 Google Drive의 <code>AetherOS/aether-os-sync.zip</code>에 파일과
                설정을 자동 동기화합니다. 이 앱이 만든 파일에만 접근(<code>drive.file</code>)하므로
                다른 개인 드라이브 파일에는 접근하지 않습니다.
              </p>

              {/* Live Status Card */}
              <div
                style={{
                  padding: 16,
                  borderRadius: 12,
                  background: 'var(--surface-panel)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 12,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {drive.status === 'synced' ? (
                      <CloudCheck size={20} color="#34d399" />
                    ) : drive.status === 'syncing' || drive.status === 'connecting' ? (
                      <RefreshCw size={20} className="os-spin" color="#38bdf8" />
                    ) : drive.status === 'error' ? (
                      <CloudOff size={20} color="#fb7185" />
                    ) : (
                      <Cloud size={20} color="var(--text-secondary)" />
                    )}
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                        {drive.status === 'synced'
                          ? drive.isDirty
                            ? '연결됨 · 변경사항 업로드 대기 중...'
                            : '실시간 동기화 활성화됨'
                          : drive.status === 'syncing'
                            ? 'Google Drive와 동기화 중...'
                            : drive.status === 'connecting'
                              ? 'Google 계정 연결 중...'
                              : drive.status === 'expired'
                                ? '인증 토큰 만료됨 (재연결 필요)'
                                : drive.status === 'error'
                                  ? '동기화 오류'
                                  : '연결되지 않음'}
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                        {drive.connectedEmail ? `${drive.connectedEmail} · ` : ''}
                        {drive.lastSyncedAt
                          ? `마지막 동기화: ${new Date(drive.lastSyncedAt).toLocaleString('ko-KR')}`
                          : '아직 동기화 기록이 없습니다'}
                      </div>
                    </div>
                  </div>

                  {drive.accessToken ? (
                    <button
                      type="button"
                      className="os-btn os-btn-danger"
                      onClick={() => drive.disconnect()}
                    >
                      연결 해제
                    </button>
                  ) : (
                    <button
                      type="button"
                      id="btn-drive-connect"
                      className="os-btn os-btn-primary"
                      disabled={drive.status === 'connecting'}
                      onClick={() => {
                        if (clientIdDraft.trim() !== drive.clientId) {
                          drive.setClientId(clientIdDraft.trim());
                        }
                        void drive.connect(true);
                      }}
                    >
                      <Cloud size={14} />
                      <span>{drive.status === 'expired' ? '다시 연결' : 'Google 계정으로 연결'}</span>
                    </button>
                  )}
                </div>

                {drive.errorMessage && (
                  <div
                    style={{
                      fontSize: 12,
                      color: '#fda4af',
                      padding: '8px 10px',
                      borderRadius: 8,
                      background: 'rgba(225, 29, 72, 0.14)',
                      border: '1px solid rgba(251, 113, 133, 0.25)',
                    }}
                  >
                    {drive.errorMessage}
                  </div>
                )}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, paddingTop: 4 }}>
                  <button
                    type="button"
                    className={`os-btn ${drive.autoSync ? 'os-btn-primary' : ''}`}
                    onClick={() => drive.setAutoSync(!drive.autoSync)}
                  >
                    <RefreshCw size={13} />
                    <span>실시간 자동 동기화: {drive.autoSync ? '켜짐 (1.5초)' : '꺼짐'}</span>
                  </button>

                  {drive.accessToken && (
                    <>
                      <button
                        type="button"
                        className="os-btn"
                        disabled={drive.status === 'syncing'}
                        onClick={() => void drive.pushNow(false)}
                      >
                        <CloudUpload size={13.5} />
                        <span>지금 업로드 (Push)</span>
                      </button>
                      <button
                        type="button"
                        className="os-btn"
                        disabled={drive.status === 'syncing'}
                        onClick={() => void drive.pullNow(false)}
                      >
                        <CloudDownload size={13.5} />
                        <span>지금 불러오기 (Pull)</span>
                      </button>
                    </>
                  )}
                </div>
              </div>
            </div>

            {/* Client ID Configuration */}
            <div>
              <label
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                  fontSize: 12.5,
                  fontWeight: 600,
                }}
              >
                <span>Google OAuth 2.0 클라이언트 ID</span>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    id="input-drive-client-id"
                    className="os-input"
                    style={{ flex: 1, fontFamily: 'var(--font-mono)', fontSize: 12 }}
                    placeholder="1234567890-abcdefg.apps.googleusercontent.com"
                    value={clientIdDraft}
                    onChange={(e) => setClientIdDraft(e.target.value)}
                  />
                  <button
                    type="button"
                    className="os-btn"
                    onClick={() => {
                      drive.setClientId(clientIdDraft.trim());
                      sys.notify('클라이언트 ID 저장됨', '이제 [Google 계정으로 연결] 버튼을 눌러 시작하세요.', 'success');
                    }}
                  >
                    저장
                  </button>
                </div>
              </label>
              <div style={{ fontSize: 11.5, color: 'var(--text-muted)', marginTop: 6 }}>
                ※ 브라우저 로컬에만 저장되며, 변경 후 1.5초 뒤 자동 업로드 · 탭 복귀 및 30초마다 자동 수신합니다.
              </div>
            </div>

            {/* 4-Step Setup Guide */}
            <div
              style={{
                padding: 14,
                borderRadius: 12,
                background: 'var(--surface-panel)',
                border: '1px solid var(--border-subtle)',
                fontSize: 12,
                lineHeight: 1.65,
                color: 'var(--text-secondary)',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'space-between',
                  marginBottom: 8,
                }}
              >
                <span style={{ fontWeight: 700, color: 'var(--text-primary)', fontSize: 12.5 }}>
                  최초 1회 무료 설정 방법 (약 2분)
                </span>
                <a
                  href="https://console.cloud.google.com/apis/credentials"
                  target="_blank"
                  rel="noreferrer"
                  className="os-btn"
                  style={{ height: 26, fontSize: 11.5, textDecoration: 'none' }}
                >
                  <span>Cloud Console 열기</span>
                  <ExternalLink size={12} />
                </a>
              </div>
              <ol style={{ margin: 0, paddingLeft: 18, display: 'flex', flexDirection: 'column', gap: 4 }}>
                <li>
                  Google Cloud Console에서 <strong>API 및 서비스 &gt; 라이브러리</strong>로 이동해{' '}
                  <strong>Google Drive API</strong>를 사용 설정합니다.
                </li>
                <li>
                  <strong>OAuth 동의 화면</strong>에서 테스트 사용자(본인 Gmail)를 추가합니다. (외부/테스트)
                </li>
                <li>
                  <strong>사용자 인증 정보 &gt; OAuth 클라이언트 ID 만들기 &gt; 웹 애플리케이션</strong>을
                  선택하고 <strong>승인된 JavaScript 원본</strong>에 아래 주소를 추가합니다:
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6, marginTop: 4 }}>
                    <code
                      style={{
                        padding: '3px 8px',
                        borderRadius: 6,
                        background: 'var(--surface-input)',
                        border: '1px solid var(--border-subtle)',
                        color: 'var(--text-primary)',
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      {currentOrigin}
                    </code>
                    <button
                      type="button"
                      className="os-btn"
                      style={{ height: 24, fontSize: 11 }}
                      onClick={() => {
                        void navigator.clipboard?.writeText(currentOrigin);
                        sys.notify('주소 복사됨', `${currentOrigin} 이 클립보드에 복사되었습니다.`, 'info');
                      }}
                    >
                      <Copy size={11.5} />
                      <span>복사</span>
                    </button>
                  </div>
                </li>
                <li>
                  발급된 클라이언트 ID(<code>.apps.googleusercontent.com</code>)를 위 입력란에 붙여넣고
                  저장한 뒤 <strong>Google 계정으로 연결</strong>을 누르면 완료됩니다.
                </li>
              </ol>
            </div>
          </>
        )}

        {tab === 'backup' && (
          <>
            <div>
              <h3 style={{ margin: '0 0 6px', fontSize: 16 }}>저장소 대시보드 & 스냅샷 백업</h3>
              <p style={{ margin: '0 0 16px', fontSize: 12.5, color: 'var(--text-secondary)' }}>
                모든 데이터는 브라우저 IndexedDB에 보관됩니다. 폴더별 사용량 점검, 로컬 복구
                스냅샷(타임머신), 그리고 전체 <code>.zip</code> 백업/복원을 한곳에서 관리합니다.
              </p>

              {/* Top Summary Counters */}
              <div
                style={{
                  padding: 16,
                  borderRadius: 12,
                  background: 'var(--surface-panel)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 14,
                  marginBottom: 16,
                }}
              >
                <div
                  style={{
                    display: 'grid',
                    gridTemplateColumns: 'repeat(3, 1fr)',
                    gap: 12,
                  }}
                >
                  <div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>총 사용 용량</div>
                    <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>
                      {formatBytes(totalBytes)}
                    </div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>파일 수</div>
                    <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{fileCount}개</div>
                  </div>
                  <div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>폴더 수</div>
                    <div style={{ fontSize: 18, fontWeight: 700, marginTop: 4 }}>{folderCount}개</div>
                  </div>
                </div>

                {/* macOS-style Segmented Storage Bar */}
                <div>
                  <div
                    style={{
                      height: 12,
                      borderRadius: 999,
                      overflow: 'hidden',
                      display: 'flex',
                      gap: 1,
                      background: 'var(--surface-input)',
                      border: '1px solid var(--border-subtle)',
                    }}
                  >
                    {storageBuckets.length === 0 ? (
                      <div style={{ flex: 1, background: 'transparent' }} />
                    ) : (
                      storageBuckets.map((b) => {
                        const pct = totalBytes > 0 ? Math.max(2, (b.bytes / totalBytes) * 100) : 0;
                        return (
                          <div
                            key={b.prefix}
                            title={`${b.label}: ${formatBytes(b.bytes)} (${b.count}개)`}
                            style={{
                              width: `${pct}%`,
                              background: b.color,
                              transition: 'width 240ms ease',
                            }}
                          />
                        );
                      })
                    )}
                  </div>

                  {storageBuckets.length > 0 && (
                    <div
                      style={{
                        display: 'flex',
                        flexWrap: 'wrap',
                        gap: '6px 14px',
                        marginTop: 10,
                        fontSize: 11.5,
                        color: 'var(--text-secondary)',
                      }}
                    >
                      {storageBuckets.map((b) => (
                        <span key={b.prefix} style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
                          <span
                            style={{
                              width: 8,
                              height: 8,
                              borderRadius: '50%',
                              background: b.color,
                              display: 'inline-block',
                            }}
                          />
                          <span>
                            {b.label} <strong style={{ color: 'var(--text-primary)' }}>{formatBytes(b.bytes)}</strong> ({b.count})
                          </span>
                        </span>
                      ))}
                    </div>
                  )}
                </div>

                {/* Largest Files Top 5 */}
                {largestFiles.length > 0 && (
                  <div
                    style={{
                      borderTop: '1px solid var(--border-subtle)',
                      paddingTop: 12,
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 6,
                    }}
                  >
                    <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
                      용량이 큰 파일 TOP {largestFiles.length}
                    </div>
                    {largestFiles.map((f) => (
                      <div
                        key={f.path}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          fontSize: 12,
                          padding: '4px 8px',
                          borderRadius: 7,
                          background: 'var(--surface-input)',
                        }}
                      >
                        <span
                          style={{
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            flex: 1,
                          }}
                          title={f.path}
                        >
                          {f.path}
                        </span>
                        <span style={{ fontFamily: 'var(--font-mono)', fontSize: 11.5, color: 'var(--text-secondary)' }}>
                          {formatBytes(f.size)}
                        </span>
                        <button
                          type="button"
                          className="os-btn"
                          style={{ height: 22, fontSize: 11, padding: '0 7px' }}
                          onClick={() => vfs.openNode(f)}
                        >
                          열기
                        </button>
                        {!f.path.startsWith('/Trash/') && (
                          <button
                            type="button"
                            className="os-btn"
                            style={{ height: 22, fontSize: 11, padding: '0 7px' }}
                            onClick={() => void vfs.trashNode(f.path)}
                            title="휴지통으로 이동"
                          >
                            <Trash2 size={11} />
                          </button>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Local Recovery Snapshots (Time Machine) */}
              <div
                style={{
                  padding: 16,
                  borderRadius: 12,
                  background: 'var(--surface-panel)',
                  border: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 10,
                  marginBottom: 16,
                }}
              >
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                    <History size={16} color="var(--accent)" />
                    <div>
                      <div style={{ fontSize: 13.5, fontWeight: 700 }}>
                        로컬 복구 스냅샷 (자동 타임머신 · 최대 10개)
                      </div>
                      <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                        Google Drive 덮어쓰기, ZIP 복원, 초기화 직전 자동 저장되며 1클릭으로 되돌릴 수 있습니다.
                      </div>
                    </div>
                  </div>
                  <button
                    type="button"
                    id="btn-create-snapshot"
                    className="os-btn os-btn-primary"
                    style={{ height: 30, fontSize: 12, flexShrink: 0 }}
                    disabled={snapshotBusy}
                    onClick={() => void handleCreateManualSnapshot()}
                  >
                    <History size={13} />
                    <span>지금 스냅샷 저장</span>
                  </button>
                </div>

                {snapshots.length === 0 ? (
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', padding: '6px 2px' }}>
                    아직 저장된 복구 스냅샷이 없습니다. [지금 스냅샷 저장]을 눌러 현재 시점을 보관해 보세요.
                  </div>
                ) : (
                  <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 220, overflowY: 'auto' }}>
                    {snapshots.map((snap) => (
                      <div
                        key={snap.id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: 8,
                          padding: '8px 10px',
                          borderRadius: 9,
                          background: 'var(--surface-input)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div style={{ minWidth: 0, flex: 1 }}>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                            <span
                              style={{
                                fontSize: 10.5,
                                fontWeight: 700,
                                padding: '1px 6px',
                                borderRadius: 5,
                                background: 'var(--accent-soft)',
                                color: 'var(--accent)',
                              }}
                            >
                              {snapshotReasonBadge(snap.reason)}
                            </span>
                            <span
                              style={{
                                fontSize: 12.5,
                                fontWeight: 600,
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {snap.label}
                            </span>
                          </div>
                          <div style={{ fontSize: 11, color: 'var(--text-muted)', marginTop: 2 }}>
                            {new Date(snap.createdAt).toLocaleString('ko-KR')} · 파일 {snap.fileCount}개 ·{' '}
                            {formatBytes(snap.totalBytes)}
                          </div>
                        </div>

                        <div style={{ display: 'flex', gap: 6, flexShrink: 0 }}>
                          <button
                            type="button"
                            className="os-btn"
                            style={{ height: 26, fontSize: 11.5 }}
                            disabled={snapshotBusy}
                            onClick={() => void handleRestoreSnapshot(snap)}
                          >
                            <RotateCcw size={11.5} />
                            <span>복원</span>
                          </button>
                          <button
                            type="button"
                            className="os-btn os-btn-danger"
                            style={{ height: 26, padding: '0 8px' }}
                            disabled={snapshotBusy}
                            onClick={() => void handleDeleteSnapshot(snap.id)}
                            title="스냅샷 삭제"
                          >
                            <Trash2 size={11.5} />
                          </button>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10 }}>
                <button
                  type="button"
                  className="os-btn os-btn-primary"
                  style={{ height: 36, padding: '0 14px' }}
                  onClick={() => void vfs.exportFullBackupZip()}
                >
                  <Download size={14} />
                  <span>전체 VFS .ZIP 백업 다운로드</span>
                </button>

                <button
                  type="button"
                  className="os-btn"
                  style={{ height: 36, padding: '0 14px' }}
                  onClick={() => backupZipInputRef.current?.click()}
                >
                  <ArchiveRestore size={14} />
                  <span>.ZIP 백업 파일에서 복원</span>
                </button>

                <input
                  ref={backupZipInputRef}
                  type="file"
                  accept=".zip"
                  style={{ display: 'none' }}
                  onChange={(e) => {
                    const file = e.target.files?.[0];
                    if (file) {
                      void vfs.importFullBackupZip(file);
                      e.target.value = '';
                    }
                  }}
                />
              </div>
            </div>

            <div
              style={{
                marginTop: 12,
                paddingTop: 16,
                borderTop: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: 13, fontWeight: 700, marginBottom: 8 }}>초기화</div>
              {!confirmReset ? (
                <button
                  type="button"
                  className="os-btn os-btn-danger"
                  onClick={() => setConfirmReset(true)}
                >
                  <RotateCcw size={13.5} />
                  <span>가상 파일 시스템 초기 상태로 리셋</span>
                </button>
              ) : (
                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                  <span style={{ fontSize: 12.5, color: '#fb7185' }}>
                    정말 모든 파일을 초기 상태로 되돌릴까요? (직전 상태는 스냅샷에 자동 보관됩니다)
                  </span>
                  <button
                    type="button"
                    className="os-btn os-btn-danger"
                    onClick={async () => {
                      await vfs.factoryResetVfs();
                      await refreshSnapshots();
                      setConfirmReset(false);
                    }}
                  >
                    확인 리셋
                  </button>
                  <button
                    type="button"
                    className="os-btn"
                    onClick={() => setConfirmReset(false)}
                  >
                    취소
                  </button>
                </div>
              )}
            </div>
          </>
        )}
      </div>
    </div>
  );
}
