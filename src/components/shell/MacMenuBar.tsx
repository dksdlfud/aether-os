import {
  Bell,
  BookmarkPlus,
  Camera,
  Check,
  ClipboardList,
  Cloud,
  CloudAlert,
  CloudCheck,
  CloudOff,
  Columns2,
  Keyboard,
  Layers,
  LayoutGrid,
  Lock,
  Moon,
  Plus,
  RefreshCw,
  Search,
  Settings,
  Smartphone,
  Sparkles,
  Sun,
  Trash2,
  Volume2,
  VolumeX,
  Wifi,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { APP_DEFINITIONS, WALLPAPER_PRESETS } from '../../os/registry/apps';
import { useDriveSyncStore } from '../../os/store/useDriveSyncStore';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { MAX_SPACES, useWindowStore } from '../../os/store/useWindowStore';
import { formatBytes } from '../../os/vfs/pathUtils';

type MenuKey = 'apple' | 'file' | 'edit' | 'view' | 'go' | 'window' | 'help' | null;

function AppleLogoSvg() {
  return (
    <svg width="13" height="15" viewBox="0 0 170 200" fill="currentColor" aria-hidden="true">
      <path d="M150.37 130.25c-2.45 5.66-5.35 10.87-8.71 15.66-4.58 6.53-8.33 11.05-11.22 13.56-4.48 4.12-9.28 6.23-14.42 6.35-3.69 0-8.14-1.05-13.32-3.18-5.19-2.12-9.97-3.17-14.34-3.17-4.58 0-9.49 1.05-14.75 3.17-5.26 2.13-9.5 3.24-12.74 3.35-4.35.13-9.13-1.9-14.34-6.08-3.69-3.03-7.61-7.82-11.77-14.37-5.93-9.17-10.72-19.72-14.38-31.66-3.66-11.95-5.49-23.38-5.49-34.28 0-12.77 3.22-23.79 9.67-33.04 6.44-9.26 14.58-13.99 24.42-14.2 4.81 0 10.42 1.49 16.84 4.46 6.42 2.98 10.55 4.49 12.39 4.54 1.45 0 6.04-1.76 13.78-5.28 7.73-3.51 14.27-4.96 19.62-4.36 14.53 1.17 25.44 6.91 32.73 17.24-13.02 7.89-19.41 18.92-19.18 33.1.22 11.04 4.13 20.23 11.73 27.55 5.29 5.14 11.53 8.48 18.71 10.02-1.5 4.49-3.17 8.84-5.04 13.02zM119.22 31.01c0 8.61-3.15 16.65-9.43 24.09-7.58 8.87-16.76 14-26.73 13.19-.13-1.05-.21-2.16-.21-3.33 0-8.26 3.59-17.1 10.77-24.94 3.43-3.89 7.78-7.12 13.05-9.7 5.26-2.55 10.24-3.95 14.94-4.21.15 1.67.21 3.31.21 4.9z" />
    </svg>
  );
}

function ControlCenterIconSvg() {
  return (
    <svg width="15" height="14" viewBox="0 0 18 16" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true">
      <rect x="1" y="2" width="16" height="5" rx="2.5" />
      <circle cx="13.5" cy="4.5" r="2.2" fill="currentColor" stroke="none" />
      <rect x="1" y="9" width="16" height="5" rx="2.5" />
      <circle cx="4.5" cy="11.5" r="2.2" fill="currentColor" stroke="none" />
    </svg>
  );
}

function BatteryIconSvg() {
  return (
    <svg width="23" height="12" viewBox="0 0 26 13" fill="none" aria-hidden="true">
      <rect x="0.75" y="1" width="21.5" height="11" rx="3" stroke="currentColor" strokeOpacity="0.85" strokeWidth="1.2" />
      <rect x="2.6" y="2.8" width="17.8" height="7.4" rx="1.6" fill="currentColor" />
      <path d="M23.6 4.5V8.5C24.5 8.1 25 7.3 25 6.5C25 5.7 24.5 4.9 23.6 4.5Z" fill="currentColor" fillOpacity="0.8" />
    </svg>
  );
}

export function MacMenuBar() {
  const theme = useSystemStore((s) => s.theme);
  const toggleTheme = useSystemStore((s) => s.toggleTheme);
  const glassBlur = useSystemStore((s) => s.glassBlur);
  const setGlassBlur = useSystemStore((s) => s.setGlassBlur);
  const soundEnabled = useSystemStore((s) => s.soundEnabled);
  const setSoundEnabled = useSystemStore((s) => s.setSoundEnabled);
  const wallpaper = useSystemStore((s) => s.wallpaper);
  const setWallpaper = useSystemStore((s) => s.setWallpaper);
  const lockScreen = useSystemStore((s) => s.lockScreen);
  const widgets = useSystemStore((s) => s.widgets);
  const updateWidgets = useSystemStore((s) => s.updateWidgets);
  const setShellMode = useSystemStore((s) => s.setShellMode);
  const setCheatSheetOpen = useSystemStore((s) => s.setCheatSheetOpen);
  const setSpotlightOpen = useSystemStore((s) => s.setSpotlightOpen);
  const setClipboardOpen = useSystemStore((s) => s.setClipboardOpen);
  const setScreenCaptureOpen = useSystemStore((s) => s.setScreenCaptureOpen);
  const setStartMenuOpen = useSystemStore((s) => s.setStartMenuOpen);
  const controlCenterOpen = useSystemStore((s) => s.controlCenterOpen);
  const setControlCenterOpen = useSystemStore((s) => s.setControlCenterOpen);
  const calendarOpen = useSystemStore((s) => s.calendarOpen);
  const setCalendarOpen = useSystemStore((s) => s.setCalendarOpen);
  const notifications = useSystemStore((s) => s.notifications);
  const clearNotifications = useSystemStore((s) => s.clearNotifications);
  const notify = useSystemStore((s) => s.notify);

  const windows = useWindowStore((s) => s.windows);
  const activeWindowId = useWindowStore((s) => s.activeWindowId);
  const spaces = useWindowStore((s) => s.spaces);
  const activeSpaceId = useWindowStore((s) => s.activeSpaceId);
  const stageManagerEnabled = useWindowStore((s) => s.stageManagerEnabled);
  const layoutPresets = useWindowStore((s) => s.layoutPresets);
  const openApp = useWindowStore((s) => s.openApp);
  const closeActiveWindow = useWindowStore((s) => s.closeActiveWindow);
  const minimizeWindow = useWindowStore((s) => s.minimizeWindow);
  const minimizeAllWindows = useWindowStore((s) => s.minimizeAllWindows);
  const toggleMaximize = useWindowStore((s) => s.toggleMaximize);
  const switchSpace = useWindowStore((s) => s.switchSpace);
  const switchSpaceByDelta = useWindowStore((s) => s.switchSpaceByDelta);
  const addSpace = useWindowStore((s) => s.addSpace);
  const toggleMissionControl = useWindowStore((s) => s.toggleMissionControl);
  const toggleStageManager = useWindowStore((s) => s.toggleStageManager);
  const saveCurrentLayoutPreset = useWindowStore((s) => s.saveCurrentLayoutPreset);
  const applyLayoutPreset = useWindowStore((s) => s.applyLayoutPreset);
  const deleteLayoutPreset = useWindowStore((s) => s.deleteLayoutPreset);

  const getTotalUsedBytes = useVfsStore((s) => s.getTotalUsedBytes);
  const createFolder = useVfsStore((s) => s.createFolder);
  const createFile = useVfsStore((s) => s.createFile);

  const driveStatus = useDriveSyncStore((s) => s.status);
  const driveClientId = useDriveSyncStore((s) => s.clientId);
  const driveConnect = useDriveSyncStore((s) => s.connect);
  const driveDirty = useDriveSyncStore((s) => s.isDirty);

  const [openMenu, setOpenMenu] = useState<MenuKey>(null);
  const [spacesPopoverOpen, setSpacesPopoverOpen] = useState(false);
  const [newPresetName, setNewPresetName] = useState('');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = setInterval(() => setNow(new Date()), 10_000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onDown = () => {
      setOpenMenu(null);
      setSpacesPopoverOpen(false);
    };
    window.addEventListener('mousedown', onDown);
    return () => window.removeEventListener('mousedown', onDown);
  }, []);

  const fallbackSpaceId = spaces[0]?.id ?? 'space-1';
  const activeSpaceIdx = Math.max(
    0,
    spaces.findIndex((sp) => sp.id === activeSpaceId)
  );
  const activeSpace = spaces[activeSpaceIdx] ?? spaces[0];

  const activeWin =
    windows.find(
      (w) =>
        w.id === activeWindowId &&
        !w.isMinimized &&
        (w.spaceId || fallbackSpaceId) === activeSpaceId
    ) ?? null;
  const activeAppLabel =
    !activeWin || activeWin.appId === 'files' ? 'Finder' : APP_DEFINITIONS[activeWin.appId].shortName;

  // Exact macOS Korean format: "12월 22일 (화) 오후 8:37"
  const monthNum = now.getMonth() + 1;
  const dayNum = now.getDate();
  const weekdays = ['일', '월', '화', '수', '목', '금', '토'];
  const wd = weekdays[now.getDay()];
  const rawHour = now.getHours();
  const ampm = rawHour < 12 ? '오전' : '오후';
  const hour12 = rawHour % 12 === 0 ? 12 : rawHour % 12;
  const minStr = String(now.getMinutes()).padStart(2, '0');
  const macDateTimeStr = `${monthNum}월 ${dayNum}일 (${wd}) ${ampm} ${hour12}:${minStr}`;

  const unreadCount = notifications.filter((n) => !n.read).length;

  const triggerMenu = (key: MenuKey) => {
    setOpenMenu((prev) => (prev === key ? null : key));
  };

  const renderDropdown = () => {
    if (!openMenu) return null;
    const items: { label: string; shortcut?: string; divider?: boolean; action: () => void }[] =
      openMenu === 'apple'
        ? [
            {
              label: '이 Mac(AetherOS)에 관하여',
              action: () =>
                notify('AetherOS Sequoia', '무서버 macOS 웹 데스크톱 · 22개 앱 · Drive 실시간 동기화', 'info'),
            },
            { label: '시스템 설정...', shortcut: '⌘,', divider: true, action: () => openApp('settings') },
            { label: 'Launchpad (모든 앱)', action: () => setStartMenuOpen(true) },
            { label: 'Spotlight 검색', shortcut: '⌘K', action: () => setSpotlightOpen(true) },
            { label: '화면 잠금', shortcut: '⌃⌘Q', divider: true, action: () => lockScreen() },
            { label: '모든 창 최소화', action: () => minimizeAllWindows() },
          ]
        : openMenu === 'file'
          ? [
              { label: '새 Finder 윈도우', shortcut: '⌘N', action: () => openApp('files') },
              {
                label: '바탕화면에 새 폴더',
                action: () => void createFolder('/Desktop', '새 폴더'),
              },
              {
                label: '바탕화면에 새 텍스트 파일',
                action: () => void createFile('/Desktop', '메모.txt', ''),
              },
              { label: '새 워드 문서 (DOCX)', divider: true, action: () => openApp('word') },
              { label: '새 엑셀 통합 문서 (XLSX)', action: () => openApp('excel') },
              { label: '새 한글 문서 (rhwp)', action: () => openApp('hwp') },
              { label: '현재 윈도우 닫기', shortcut: '⌥W', divider: true, action: () => closeActiveWindow() },
            ]
          : openMenu === 'edit'
            ? [
                {
                  label: '클립보드 히스토리 매니저',
                  shortcut: '⇧⌘V',
                  action: () => setClipboardOpen(true),
                },
                {
                  label: '화면 캡처 & 어노테이션',
                  shortcut: '⇧⌘4',
                  action: () => setScreenCaptureOpen(true),
                },
                {
                  label: 'Spotlight 수식/검색',
                  shortcut: '⌘K',
                  divider: true,
                  action: () => setSpotlightOpen(true),
                },
                { label: '노트 & 체크리스트 열기', action: () => openApp('notes') },
                { label: 'BlockNote 위키 열기', action: () => openApp('blocknote') },
              ]
            : openMenu === 'view'
              ? [
                  {
                    label: theme === 'dark' ? '라이트 모드로 전환' : '다크 모드로 전환',
                    action: () => toggleTheme(),
                  },
                  {
                    label: widgets.showClock ? 'Sonoma 위젯 숨기기' : 'Sonoma 위젯 표시',
                    action: () => updateWidgets({ showClock: !widgets.showClock }),
                  },
                  {
                    label: glassBlur ? '글래스 블러 끄기' : '글래스 블러 켜기',
                    action: () => setGlassBlur(!glassBlur),
                  },
                  { label: '모바일 모드로 전환', divider: true, action: () => setShellMode('mobile') },
                ]
              : openMenu === 'go'
                ? [
                    { label: '바탕화면 (/Desktop)', action: () => openApp('files', { initialDir: '/Desktop' }) },
                    { label: '문서 (/Documents)', action: () => openApp('files', { initialDir: '/Documents' }) },
                    { label: '사진 (/Pictures)', action: () => openApp('files', { initialDir: '/Pictures' }) },
                    { label: '응용 프로그램 (Launchpad)', divider: true, action: () => setStartMenuOpen(true) },
                    { label: '터미널', action: () => openApp('terminal') },
                  ]
                : openMenu === 'window'
                  ? [
                      {
                        label: 'Mission Control (전체 창 보기)',
                        shortcut: 'F3',
                        action: () => toggleMissionControl(),
                      },
                      {
                        label: stageManagerEnabled ? 'Stage Manager 끄기' : 'Stage Manager 켜기',
                        action: () => toggleStageManager(),
                      },
                      {
                        label: '이전 Space로 이동',
                        shortcut: '⌃←',
                        divider: true,
                        action: () => switchSpaceByDelta(-1),
                      },
                      {
                        label: '다음 Space로 이동',
                        shortcut: '⌃→',
                        action: () => switchSpaceByDelta(1),
                      },
                      {
                        label: '현재 창 최소화 (Genie)',
                        shortcut: '⌘M',
                        divider: true,
                        action: () => activeWin && minimizeWindow(activeWin.id),
                      },
                      {
                        label: '확대/축소',
                        action: () => activeWin && toggleMaximize(activeWin.id),
                      },
                      { label: '현재 Space 모든 창 최소화', divider: true, action: () => minimizeAllWindows() },
                    ]
                  : [
                      { label: '키보드 단축키 치트시트', shortcut: 'F1', action: () => setCheatSheetOpen(true) },
                      {
                        label: 'Google Drive 동기화 설정',
                        action: () => openApp('settings', { initialTab: 'sync' }),
                      },
                    ];

    const leftMap: Record<Exclude<MenuKey, null>, number> = {
      apple: 8,
      file: 112,
      edit: 158,
      view: 204,
      go: 250,
      window: 296,
      help: 356,
    };

    return (
      <div
        className="os-popover mac-menu-dropdown"
        style={{ left: leftMap[openMenu] }}
        onMouseDown={(e) => e.stopPropagation()}
      >
        {items.map((item, idx) => (
          <div key={idx}>
            {item.divider && <div className="ctx-divider" />}
            <button
              type="button"
              className="ctx-item mac-menu-drop-item"
              onClick={() => {
                item.action();
                setOpenMenu(null);
              }}
            >
              <span>{item.label}</span>
              {item.shortcut && <span className="ctx-shortcut">{item.shortcut}</span>}
            </button>
          </div>
        ))}
      </div>
    );
  };

  const handleSavePresetFromMenuBar = () => {
    if (!newPresetName.trim()) return;
    const saved = saveCurrentLayoutPreset(newPresetName.trim());
    if (saved) {
      setNewPresetName('');
    }
  };

  return (
    <>
      <header
        className="mac-menubar"
        onMouseDown={(e) => e.stopPropagation()}
      >
        {/* Left: Apple emblem + Active App + Menu Items */}
        <div className="mac-menubar-left">
          <button
            type="button"
            className={`mac-mb-btn mac-mb-apple ${openMenu === 'apple' ? 'is-open' : ''}`}
            onClick={() => triggerMenu('apple')}
            onMouseEnter={() => openMenu && setOpenMenu('apple')}
            aria-label="AetherOS 시스템 메뉴"
          >
            <AppleLogoSvg />
          </button>

          <button
            type="button"
            className="mac-mb-btn mac-mb-appname"
            onClick={() => (activeWin ? openApp(activeWin.appId) : openApp('files'))}
          >
            {activeAppLabel}
          </button>

          {(
            [
              ['file', '파일'],
              ['edit', '편집'],
              ['view', '보기'],
              ['go', '이동'],
              ['window', '윈도우'],
              ['help', '도움말'],
            ] as const
          ).map(([key, label]) => (
            <button
              key={key}
              type="button"
              className={`mac-mb-btn ${openMenu === key ? 'is-open' : ''}`}
              onClick={() => triggerMenu(key)}
              onMouseEnter={() => openMenu && setOpenMenu(key)}
            >
              {label}
            </button>
          ))}
        </div>

        {/* Right: Spaces, Mission Control, Capture, Clipboard, Drive, Battery, Wi-Fi, Spotlight, Control Center, Date/Time */}
        <div className="mac-menubar-right">
          {/* Spaces & Layout Presets Pill */}
          <button
            type="button"
            id="btn-menubar-spaces"
            className={`mac-mb-btn mac-mb-space-pill ${spacesPopoverOpen ? 'is-open' : ''}`}
            title="가상 데스크톱(Spaces) 및 레이아웃 프리셋 (Ctrl + ←/→)"
            onClick={() => {
              setOpenMenu(null);
              setControlCenterOpen(false);
              setCalendarOpen(false);
              setSpacesPopoverOpen((v) => !v);
            }}
          >
            <span className="mac-mb-space-num">{activeSpaceIdx + 1}</span>
            <span>{activeSpace?.name ?? '데스크톱 1'}</span>
          </button>

          {/* Mission Control Quick Trigger */}
          <button
            type="button"
            id="btn-menubar-mc"
            className="mac-mb-icon-btn"
            title="Mission Control (F3 / Ctrl+↑)"
            onClick={() => {
              setSpacesPopoverOpen(false);
              toggleMissionControl();
            }}
          >
            <Layers size={13.5} strokeWidth={2.2} />
          </button>

          {/* Screen Capture Quick Trigger */}
          <button
            type="button"
            id="btn-menubar-capture"
            className="mac-mb-icon-btn"
            title="화면 캡처 & 어노테이션 (Ctrl/⌘ + Shift + 4)"
            onClick={() => {
              setSpacesPopoverOpen(false);
              setScreenCaptureOpen(true);
            }}
          >
            <Camera size={13.5} strokeWidth={2.1} />
          </button>

          {/* Clipboard History Quick Trigger */}
          <button
            type="button"
            id="btn-menubar-clipboard"
            className="mac-mb-icon-btn"
            title="클립보드 히스토리 (Ctrl/⌘ + Shift + V)"
            onClick={() => {
              setSpacesPopoverOpen(false);
              setClipboardOpen(true);
            }}
          >
            <ClipboardList size={13.5} strokeWidth={2.1} />
          </button>

          <button
            type="button"
            className="mac-mb-icon-btn"
            title={
              driveStatus === 'synced'
                ? 'Google Drive 실시간 동기화됨'
                : driveStatus === 'syncing'
                  ? 'Google Drive 동기화 중...'
                  : 'Google Drive 동기화 설정'
            }
            onClick={() => {
              if (driveStatus === 'disconnected' && driveClientId.trim()) {
                void driveConnect();
              } else {
                openApp('settings', { initialTab: 'sync' });
              }
            }}
          >
            {driveStatus === 'syncing' ? (
              <RefreshCw size={13} className="os-spin" />
            ) : driveStatus === 'synced' ? (
              <CloudCheck size={14} color={driveDirty ? '#fbbf24' : '#ffffff'} />
            ) : driveStatus === 'error' ? (
              <CloudAlert size={14} color="#fb7185" />
            ) : driveClientId ? (
              <Cloud size={14} style={{ opacity: 0.85 }} />
            ) : (
              <CloudOff size={13} style={{ opacity: 0.55 }} />
            )}
          </button>

          <span className="mac-mb-status-icon" title="배터리 100% (전원 연결됨)">
            <BatteryIconSvg />
          </span>

          <span className="mac-mb-status-icon" title="Wi-Fi 연결됨">
            <Wifi size={14} strokeWidth={2.2} />
          </span>

          <button
            type="button"
            id="btn-menubar-spotlight"
            className="mac-mb-icon-btn"
            title="Spotlight 검색 (⌘K / Ctrl+K)"
            onClick={() => setSpotlightOpen(true)}
          >
            <Search size={13.5} strokeWidth={2.3} />
          </button>

          <button
            type="button"
            id="btn-menubar-cc"
            className={`mac-mb-icon-btn ${controlCenterOpen ? 'is-open' : ''}`}
            title="제어 센터"
            onClick={() => {
              setSpacesPopoverOpen(false);
              setControlCenterOpen(!controlCenterOpen);
            }}
          >
            <ControlCenterIconSvg />
          </button>

          <button
            type="button"
            id="btn-menubar-clock"
            className={`mac-mb-btn mac-mb-clock ${calendarOpen ? 'is-open' : ''}`}
            onClick={() => {
              setSpacesPopoverOpen(false);
              setCalendarOpen(!calendarOpen);
            }}
          >
            <span>{macDateTimeStr}</span>
            {unreadCount > 0 && <span className="mac-mb-unread-dot" />}
          </button>
        </div>
      </header>

      {renderDropdown()}

      {/* Spaces & Window Layout Presets Popover */}
      {spacesPopoverOpen && (
        <section
          id="menubar-spaces-popover"
          className="os-popover mac-spaces-popover"
          aria-label="Spaces 및 레이아웃 프리셋"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 8 }}>
            <span style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)' }}>
              가상 데스크톱 (Spaces · ⌃←/→)
            </span>
            <button
              type="button"
              className="os-btn"
              style={{ height: 22, fontSize: 11, padding: '0 8px' }}
              onClick={() => {
                setSpacesPopoverOpen(false);
                toggleMissionControl();
              }}
            >
              Mission Control (F3)
            </button>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: 'repeat(2, 1fr)', gap: 6, marginBottom: 10 }}>
            {spaces.map((sp, idx) => {
              const isCur = sp.id === activeSpaceId;
              const winCount = windows.filter(
                (w) => (w.spaceId || fallbackSpaceId) === sp.id
              ).length;
              return (
                <button
                  key={sp.id}
                  type="button"
                  className={`mac-space-pop-item ${isCur ? 'is-active' : ''}`}
                  onClick={() => {
                    switchSpace(sp.id);
                    setSpacesPopoverOpen(false);
                  }}
                >
                  <span className="mac-space-pop-idx">{idx + 1}</span>
                  <div style={{ minWidth: 0, textAlign: 'left', flex: 1 }}>
                    <div style={{ fontSize: 12, fontWeight: 600, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {sp.name}
                    </div>
                    <div style={{ fontSize: 10.5, opacity: 0.72 }}>열린 창 {winCount}개</div>
                  </div>
                </button>
              );
            })}
            {spaces.length < MAX_SPACES && (
              <button
                type="button"
                className="mac-space-pop-item is-add"
                onClick={() => {
                  const id = addSpace();
                  if (id) switchSpace(id);
                }}
              >
                <Plus size={14} />
                <span style={{ fontSize: 11.5, fontWeight: 600 }}>새 데스크톱</span>
              </button>
            )}
          </div>

          <div
            style={{
              borderTop: '1px solid var(--border-subtle)',
              paddingTop: 10,
              marginBottom: 10,
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 12, fontWeight: 600 }}>
              <Columns2 size={14} color="var(--accent)" />
              <span>Stage Manager</span>
            </div>
            <button
              type="button"
              className={`os-btn ${stageManagerEnabled ? 'os-btn-primary' : ''}`}
              style={{ height: 24, fontSize: 11, padding: '0 10px' }}
              onClick={toggleStageManager}
            >
              {stageManagerEnabled ? '켜짐' : '꺼짐'}
            </button>
          </div>

          {/* Layout Presets */}
          <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: 10 }}>
            <div style={{ fontSize: 11.5, fontWeight: 700, color: 'var(--text-secondary)', marginBottom: 7 }}>
              창 레이아웃 프리셋 (1클릭 복원)
            </div>
            <div style={{ display: 'flex', flexDirection: 'column', gap: 5, maxHeight: 170, overflowY: 'auto' }}>
              {layoutPresets.map((preset) => (
                <div key={preset.id} style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
                  <button
                    type="button"
                    className="mac-preset-pop-btn"
                    onClick={() => {
                      applyLayoutPreset(preset.id);
                      setSpacesPopoverOpen(false);
                    }}
                  >
                    <div style={{ textAlign: 'left', minWidth: 0, flex: 1 }}>
                      <div style={{ fontSize: 12, fontWeight: 600 }}>{preset.name}</div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-secondary)', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {preset.description}
                      </div>
                    </div>
                  </button>
                  {!preset.builtIn && (
                    <button
                      type="button"
                      className="win-tool-btn"
                      title="프리셋 삭제"
                      onClick={() => deleteLayoutPreset(preset.id)}
                    >
                      <Trash2 size={12} />
                    </button>
                  )}
                </div>
              ))}
            </div>

            {/* Save Current Layout Inline */}
            <div style={{ display: 'flex', gap: 6, marginTop: 8 }}>
              <input
                type="text"
                className="os-input"
                style={{ flex: 1, height: 28, fontSize: 11.5 }}
                placeholder="현재 창 배치 이름 (예: 작업 모드)"
                value={newPresetName}
                onChange={(e) => setNewPresetName(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSavePresetFromMenuBar();
                }}
              />
              <button
                type="button"
                className="os-btn os-btn-primary"
                style={{ height: 28, fontSize: 11.5, padding: '0 10px' }}
                disabled={!newPresetName.trim()}
                onClick={handleSavePresetFromMenuBar}
              >
                {newPresetName.trim() ? <Check size={12} /> : <BookmarkPlus size={12} />}
                <span>저장</span>
              </button>
            </div>
          </div>
        </section>
      )}

      {/* macOS Sonoma Control Center Popover */}
      {controlCenterOpen && (
        <section
          className="os-popover mac-control-center"
          aria-label="macOS 제어 센터"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <div className="mac-cc-card" style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
              <button
                type="button"
                className="mac-cc-row"
                onClick={() =>
                  driveStatus === 'disconnected' && driveClientId.trim()
                    ? void driveConnect()
                    : openApp('settings', { initialTab: 'sync' })
                }
              >
                <span className={`mac-cc-circle ${driveStatus === 'synced' ? 'is-on' : ''}`}>
                  <Cloud size={14} />
                </span>
                <div style={{ textAlign: 'left', minWidth: 0 }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>Drive 동기화</div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                    {driveStatus === 'synced' ? '실시간 연결됨' : '설정 열기'}
                  </div>
                </div>
              </button>

              <button
                type="button"
                className="mac-cc-row"
                onClick={() => setSoundEnabled(!soundEnabled)}
              >
                <span className={`mac-cc-circle ${soundEnabled ? 'is-on' : ''}`}>
                  {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
                </span>
                <div style={{ textAlign: 'left' }}>
                  <div style={{ fontSize: 12, fontWeight: 600 }}>시스템 사운드</div>
                  <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                    {soundEnabled ? '켬' : '무음'}
                  </div>
                </div>
              </button>
            </div>

            <div style={{ display: 'grid', gridTemplateRows: '1fr 1fr', gap: 10 }}>
              <button
                type="button"
                className={`mac-cc-card mac-cc-toggle ${theme === 'dark' ? 'is-on' : ''}`}
                onClick={toggleTheme}
              >
                <span className={`mac-cc-circle ${theme === 'dark' ? 'is-on' : ''}`}>
                  {theme === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
                </span>
                <span style={{ fontSize: 12, fontWeight: 600 }}>
                  {theme === 'dark' ? '다크 모드' : '라이트 모드'}
                </span>
              </button>

              <button
                type="button"
                className={`mac-cc-card mac-cc-toggle ${stageManagerEnabled ? 'is-on' : ''}`}
                onClick={toggleStageManager}
              >
                <span className={`mac-cc-circle ${stageManagerEnabled ? 'is-on' : ''}`}>
                  <Columns2 size={14} />
                </span>
                <span style={{ fontSize: 12, fontWeight: 600 }}>Stage Manager</span>
              </button>
            </div>
          </div>

          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
            <button
              type="button"
              className={`mac-cc-card mac-cc-toggle ${glassBlur ? 'is-on' : ''}`}
              onClick={() => setGlassBlur(!glassBlur)}
            >
              <span className={`mac-cc-circle ${glassBlur ? 'is-on' : ''}`}>
                <Sparkles size={14} />
              </span>
              <span style={{ fontSize: 12, fontWeight: 600 }}>반투명 블러</span>
            </button>

            <button
              type="button"
              className="mac-cc-card mac-cc-toggle"
              onClick={() => {
                setControlCenterOpen(false);
                toggleMissionControl();
              }}
            >
              <span className="mac-cc-circle">
                <Layers size={14} />
              </span>
              <span style={{ fontSize: 12, fontWeight: 600 }}>Mission Control</span>
            </button>
          </div>

          {/* Widgets */}
          <div className="mac-cc-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>바탕화면 위젯</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {(
                [
                  ['showClock', 'Sonoma 위젯'],
                  ['showPomodoro', '뽀모도로'],
                  ['showTodo', '할 일'],
                ] as const
              ).map(([k, label]) => (
                <button
                  key={k}
                  type="button"
                  className={`os-btn ${widgets[k] ? 'os-btn-primary' : ''}`}
                  style={{ height: 26, fontSize: 11 }}
                  onClick={() => updateWidgets({ [k]: !widgets[k] })}
                >
                  {label}
                </button>
              ))}
            </div>
          </div>

          {/* Wallpaper Switcher */}
          <div className="mac-cc-card" style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
            <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--text-secondary)' }}>배경화면</div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 6 }}>
              {WALLPAPER_PRESETS.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  title={wp.name}
                  onClick={() => setWallpaper(wp.url)}
                  style={{
                    height: 40,
                    borderRadius: 7,
                    border: wallpaper === wp.url ? '2px solid var(--accent)' : '1px solid var(--border-subtle)',
                    backgroundImage: `url(${wp.url})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    cursor: 'pointer',
                  }}
                />
              ))}
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', padding: '0 2px', fontSize: 11, color: 'var(--text-secondary)' }}>
            <span>VFS 사용량: {formatBytes(getTotalUsedBytes())}</span>
            <div style={{ display: 'flex', gap: 6 }}>
              <button type="button" className="win-tool-btn" title="Launchpad" onClick={() => setStartMenuOpen(true)}>
                <LayoutGrid size={14} />
              </button>
              <button type="button" className="win-tool-btn" title="단축키" onClick={() => setCheatSheetOpen(true)}>
                <Keyboard size={14} />
              </button>
              <button type="button" className="win-tool-btn" title="모바일 쉘" onClick={() => setShellMode('mobile')}>
                <Smartphone size={14} />
              </button>
              <button type="button" className="win-tool-btn" title="설정" onClick={() => openApp('settings')}>
                <Settings size={14} />
              </button>
              <button type="button" className="win-tool-btn" title="화면 잠금" onClick={lockScreen}>
                <Lock size={14} />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* macOS Notification Center Drawer (top-right) */}
      {calendarOpen && (
        <section
          className="os-popover mac-notif-center"
          aria-label="알림 센터"
          onMouseDown={(e) => e.stopPropagation()}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
              <Bell size={14} color="var(--accent)" />
              <span>알림 센터</span>
            </div>
            {notifications.length > 0 && (
              <button
                type="button"
                className="os-btn"
                style={{ height: 24, fontSize: 11, padding: '0 9px' }}
                onClick={clearNotifications}
              >
                모두 지우기
              </button>
            )}
          </div>
          {notifications.length === 0 ? (
            <div style={{ padding: '28px 12px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
              새로운 알림이 없습니다.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, maxHeight: 420, overflowY: 'auto' }}>
              {notifications.slice(0, 12).map((n) => (
                <div key={n.id} className="mac-cc-card" style={{ padding: '10px 12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong style={{ fontSize: 12 }}>{n.title}</strong>
                    <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>
                      {new Date(n.timestamp).toLocaleTimeString('ko-KR', { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3, lineHeight: 1.4 }}>
                    {n.message}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      )}
    </>
  );
}
