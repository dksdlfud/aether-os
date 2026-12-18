import {
  Bell,
  Calendar as CalendarIcon,
  Cloud,
  CloudAlert,
  CloudCheck,
  CloudOff,
  Keyboard,
  LayoutGrid,
  Lock,
  Moon,
  RefreshCw,
  Search,
  Settings,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  User,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  ALL_APPS,
  APP_CATEGORIES,
  APP_DEFINITIONS,
  PINNED_TASKBAR_APPS,
  WALLPAPER_PRESETS,
  type AppCategoryId,
} from '../../os/registry/apps';
import { useDriveSyncStore } from '../../os/store/useDriveSyncStore';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { AppId } from '../../os/types';
import { formatBytes } from '../../os/vfs/pathUtils';
import { AppSquircleIcon, TrashDockIcon } from '../ui/OsIcons';

export function Taskbar() {
  const theme = useSystemStore((s) => s.theme);
  const toggleTheme = useSystemStore((s) => s.toggleTheme);
  const glassBlur = useSystemStore((s) => s.glassBlur);
  const setGlassBlur = useSystemStore((s) => s.setGlassBlur);
  const soundEnabled = useSystemStore((s) => s.soundEnabled);
  const setSoundEnabled = useSystemStore((s) => s.setSoundEnabled);
  const wallpaper = useSystemStore((s) => s.wallpaper);
  const setWallpaper = useSystemStore((s) => s.setWallpaper);
  const username = useSystemStore((s) => s.username);
  const lockScreen = useSystemStore((s) => s.lockScreen);
  const widgets = useSystemStore((s) => s.widgets);
  const updateWidgets = useSystemStore((s) => s.updateWidgets);
  const setShellMode = useSystemStore((s) => s.setShellMode);
  const setCheatSheetOpen = useSystemStore((s) => s.setCheatSheetOpen);

  const startMenuOpen = useSystemStore((s) => s.startMenuOpen);
  const setStartMenuOpen = useSystemStore((s) => s.setStartMenuOpen);
  const setSpotlightOpen = useSystemStore((s) => s.setSpotlightOpen);
  const controlCenterOpen = useSystemStore((s) => s.controlCenterOpen);
  const setControlCenterOpen = useSystemStore((s) => s.setControlCenterOpen);
  const calendarOpen = useSystemStore((s) => s.calendarOpen);
  const setCalendarOpen = useSystemStore((s) => s.setCalendarOpen);
  const notifications = useSystemStore((s) => s.notifications);
  const clearNotifications = useSystemStore((s) => s.clearNotifications);
  const openContextMenu = useSystemStore((s) => s.openContextMenu);
  const closeAllPopovers = useSystemStore((s) => s.closeAllPopovers);

  const windows = useWindowStore((s) => s.windows);
  const activeWindowId = useWindowStore((s) => s.activeWindowId);
  const handleDockClick = useWindowStore((s) => s.handleDockClick);
  const openApp = useWindowStore((s) => s.openApp);
  const minimizeAllWindows = useWindowStore((s) => s.minimizeAllWindows);

  const nodes = useVfsStore((s) => s.nodes);
  const listChildren = useVfsStore((s) => s.listChildren);
  const emptyTrash = useVfsStore((s) => s.emptyTrash);
  const getTotalUsedBytes = useVfsStore((s) => s.getTotalUsedBytes);
  void nodes;

  const driveStatus = useDriveSyncStore((s) => s.status);
  const driveClientId = useDriveSyncStore((s) => s.clientId);
  const driveConnect = useDriveSyncStore((s) => s.connect);
  const driveDirty = useDriveSyncStore((s) => s.isDirty);

  const [selectedCategory, setSelectedCategory] = useState<'all' | AppCategoryId>('all');
  const [drawerSearch, setDrawerSearch] = useState('');
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);

  useEffect(() => {
    if (!startMenuOpen) {
      setDrawerSearch('');
    }
  }, [startMenuOpen]);

  // Taskbar shows ONLY pinned essentials + currently running unpinned apps
  const taskbarApps = useMemo<AppId[]>(() => {
    const list: AppId[] = [...PINNED_TASKBAR_APPS];
    for (const w of windows) {
      if (!list.includes(w.appId)) {
        list.push(w.appId);
      }
    }
    return list;
  }, [windows]);

  const trashItems = listChildren('/Trash');
  const unreadCount = notifications.filter((n) => !n.read).length;

  const filteredApps = useMemo(() => {
    const q = drawerSearch.trim().toLowerCase();
    return ALL_APPS.filter((id) => {
      const def = APP_DEFINITIONS[id];
      if (selectedCategory !== 'all' && def.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        def.name.toLowerCase().includes(q) ||
        def.shortName.toLowerCase().includes(q) ||
        def.subtitle.toLowerCase().includes(q) ||
        id.includes(q)
      );
    });
  }, [drawerSearch, selectedCategory]);

  const timeStr = now.toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const dateStr = now.toLocaleDateString('ko-KR', {
    month: 'numeric',
    day: 'numeric',
    weekday: 'short',
  });

  // Mini month calendar grid
  const year = now.getFullYear();
  const month = now.getMonth();
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const calendarCells: (number | null)[] = [
    ...Array.from({ length: firstDay }, () => null),
    ...Array.from({ length: daysInMonth }, (_, i) => i + 1),
  ];

  const launchFromDrawer = (appId: AppId) => {
    openApp(appId);
    setStartMenuOpen(false);
  };

  return (
    <>
      {/* 1. Material Design 3 + Windows 11 Categorized Start Menu / App Drawer */}
      {startMenuOpen && (
        <section
          id="m3-start-menu"
          className="os-popover m3-start-menu"
          aria-label="시작 메뉴 및 앱 서랍"
          onMouseDown={(e) => e.stopPropagation()}
        >
          {/* Search & Category Filter Chips */}
          <div style={{ padding: '18px 20px 12px', display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 10,
                height: 44,
                padding: '0 16px',
                borderRadius: 9999,
                background: 'var(--surface-panel)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <Search size={17} color="var(--text-secondary)" />
              <input
                autoFocus
                value={drawerSearch}
                onChange={(e) => setDrawerSearch(e.target.value)}
                placeholder="앱 이름 또는 기능 검색..."
                style={{
                  flex: 1,
                  border: 'none',
                  background: 'transparent',
                  color: 'var(--text-primary)',
                  fontSize: 13.5,
                  outline: 'none',
                }}
              />
              {drawerSearch && (
                <button
                  type="button"
                  className="win-tool-btn"
                  onClick={() => setDrawerSearch('')}
                  style={{ fontSize: 12 }}
                >
                  ✕
                </button>
              )}
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 6, overflowX: 'auto', paddingBottom: 2 }}>
              <button
                type="button"
                className={`m3-chip ${selectedCategory === 'all' ? 'is-selected' : ''}`}
                onClick={() => setSelectedCategory('all')}
              >
                전체 ({ALL_APPS.length})
              </button>
              {APP_CATEGORIES.map((cat) => {
                const count = ALL_APPS.filter((id) => APP_DEFINITIONS[id].category === cat.id).length;
                return (
                  <button
                    key={cat.id}
                    type="button"
                    className={`m3-chip ${selectedCategory === cat.id ? 'is-selected' : ''}`}
                    onClick={() => setSelectedCategory(cat.id)}
                  >
                    {cat.label} ({count})
                  </button>
                );
              })}
            </div>
          </div>

          {/* Categorized App List */}
          <div style={{ flex: 1, overflowY: 'auto', padding: '4px 20px 18px', display: 'flex', flexDirection: 'column', gap: 18 }}>
            {filteredApps.length === 0 ? (
              <div style={{ padding: '40px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                일치하는 앱이 없습니다.
              </div>
            ) : selectedCategory === 'all' && !drawerSearch.trim() ? (
              APP_CATEGORIES.map((cat) => {
                const catApps = filteredApps.filter((id) => APP_DEFINITIONS[id].category === cat.id);
                if (catApps.length === 0) return null;
                return (
                  <div key={cat.id}>
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'baseline',
                        justifyContent: 'space-between',
                        padding: '0 4px 8px',
                      }}
                    >
                      <span style={{ fontSize: 12.5, fontWeight: 700, color: 'var(--text-primary)' }}>
                        {cat.label}
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {cat.description}
                      </span>
                    </div>
                    <div
                      style={{
                        display: 'grid',
                        gridTemplateColumns: 'repeat(3, minmax(0, 1fr))',
                        gap: 6,
                      }}
                    >
                      {catApps.map((appId) => {
                        const def = APP_DEFINITIONS[appId];
                        return (
                          <button
                            key={appId}
                            type="button"
                            id={`start-app-${appId}`}
                            className="m3-app-tile"
                            onClick={() => launchFromDrawer(appId)}
                          >
                            <AppSquircleIcon appId={appId} size={40} />
                            <div style={{ minWidth: 0, flex: 1 }}>
                              <div style={{ fontSize: 13, fontWeight: 600 }}>{def.name}</div>
                              <div
                                style={{
                                  fontSize: 11.5,
                                  color: 'var(--text-secondary)',
                                  overflow: 'hidden',
                                  textOverflow: 'ellipsis',
                                  whiteSpace: 'nowrap',
                                  marginTop: 1,
                                }}
                              >
                                {def.subtitle}
                              </div>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            ) : (
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                  gap: 6,
                }}
              >
                {filteredApps.map((appId) => {
                  const def = APP_DEFINITIONS[appId];
                  return (
                    <button
                      key={appId}
                      type="button"
                      id={`start-app-${appId}`}
                      className="m3-app-tile"
                      onClick={() => launchFromDrawer(appId)}
                    >
                      <AppSquircleIcon appId={appId} size={40} />
                      <div style={{ minWidth: 0, flex: 1 }}>
                        <div style={{ fontSize: 13, fontWeight: 600 }}>{def.name}</div>
                        <div
                          style={{
                            fontSize: 11.5,
                            color: 'var(--text-secondary)',
                            overflow: 'hidden',
                            textOverflow: 'ellipsis',
                            whiteSpace: 'nowrap',
                            marginTop: 1,
                          }}
                        >
                          {def.subtitle}
                        </div>
                      </div>
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          {/* Start Menu Footer */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '12px 20px',
              borderTop: '1px solid var(--border-subtle)',
              background: 'var(--surface-sidebar)',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
              <div
                style={{
                  width: 34,
                  height: 34,
                  borderRadius: '50%',
                  background: 'var(--accent-soft)',
                  color: 'var(--accent)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <User size={17} />
              </div>
              <div>
                <div style={{ fontSize: 12.5, fontWeight: 700 }}>{username}</div>
                <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                  VFS {formatBytes(getTotalUsedBytes())} 사용 중
                </div>
              </div>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
              <button
                type="button"
                id="btn-cheatsheet"
                className="os-btn"
                title="단축키 가이드 (F1)"
                onClick={() => {
                  setStartMenuOpen(false);
                  setCheatSheetOpen(true);
                }}
              >
                <Keyboard size={14} />
                <span>단축키</span>
              </button>
              <button
                type="button"
                className="tb-icon-btn"
                style={{ width: 34, height: 34 }}
                title="시스템 설정"
                onClick={() => launchFromDrawer('settings')}
              >
                <Settings size={16} />
              </button>
              <button
                type="button"
                className="tb-icon-btn"
                style={{ width: 34, height: 34 }}
                title="화면 잠금"
                onClick={() => lockScreen()}
              >
                <Lock size={16} />
              </button>
            </div>
          </div>
        </section>
      )}

      {/* 2. Android M3 + Windows 11 Quick Settings Flyout */}
      {controlCenterOpen && (
        <section
          className="os-popover"
          aria-label="빠른 설정"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            bottom: 70,
            right: 16,
            width: 332,
            padding: 18,
            zIndex: 9400,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            animation: 'popIn 0.16s var(--ease-m3-decel)',
          }}
        >
          <div style={{ fontSize: 13, fontWeight: 700 }}>빠른 설정</div>

          {/* M3 2x2 Tonal Quick Tiles */}
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              type="button"
              className={`os-btn ${theme === 'dark' ? 'os-btn-primary' : ''}`}
              style={{ height: 48, borderRadius: 16, justifyContent: 'flex-start', padding: '0 14px' }}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Moon size={16} /> : <Sun size={16} />}
              <span>{theme === 'dark' ? '다크 테마' : '라이트 테마'}</span>
            </button>

            <button
              type="button"
              className={`os-btn ${glassBlur ? 'os-btn-primary' : ''}`}
              style={{ height: 48, borderRadius: 16, justifyContent: 'flex-start', padding: '0 14px' }}
              onClick={() => setGlassBlur(!glassBlur)}
            >
              <Sparkles size={16} />
              <span>블러 효과</span>
            </button>

            <button
              type="button"
              className={`os-btn ${soundEnabled ? 'os-btn-primary' : ''}`}
              style={{ height: 48, borderRadius: 16, justifyContent: 'flex-start', padding: '0 14px' }}
              onClick={() => setSoundEnabled(!soundEnabled)}
            >
              {soundEnabled ? <Volume2 size={16} /> : <VolumeX size={16} />}
              <span>시스템 효과음</span>
            </button>

            <button
              type="button"
              className="os-btn"
              style={{ height: 48, borderRadius: 16, justifyContent: 'flex-start', padding: '0 14px' }}
              onClick={() => {
                setShellMode('mobile');
                setControlCenterOpen(false);
              }}
            >
              <Smartphone size={16} />
              <span>모바일 모드</span>
            </button>
          </div>

          {/* Desktop Widgets */}
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 8 }}>
              바탕화면 위젯
            </div>
            <div style={{ display: 'flex', gap: 6 }}>
              <button
                type="button"
                className={`m3-chip ${widgets.showClock ? 'is-selected' : ''}`}
                style={{ flex: 1 }}
                onClick={() => updateWidgets({ showClock: !widgets.showClock })}
              >
                시계
              </button>
              <button
                type="button"
                className={`m3-chip ${widgets.showPomodoro ? 'is-selected' : ''}`}
                style={{ flex: 1 }}
                onClick={() => updateWidgets({ showPomodoro: !widgets.showPomodoro })}
              >
                뽀모도로
              </button>
              <button
                type="button"
                className={`m3-chip ${widgets.showTodo ? 'is-selected' : ''}`}
                style={{ flex: 1 }}
                onClick={() => updateWidgets({ showTodo: !widgets.showTodo })}
              >
                할 일
              </button>
            </div>
          </div>

          {/* Wallpaper Quick Strip */}
          <div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', fontWeight: 600, marginBottom: 8 }}>
              배경화면
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 8 }}>
              {WALLPAPER_PRESETS.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => setWallpaper(wp.url)}
                  style={{
                    height: 52,
                    borderRadius: 12,
                    border:
                      wallpaper === wp.url
                        ? '2px solid var(--accent)'
                        : '1px solid var(--border-subtle)',
                    backgroundImage: `url(${wp.url})`,
                    backgroundSize: 'cover',
                    backgroundPosition: 'center',
                    cursor: 'pointer',
                  }}
                  title={wp.name}
                />
              ))}
            </div>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              paddingTop: 10,
              borderTop: '1px solid var(--border-subtle)',
            }}
          >
            <button
              type="button"
              className="os-btn"
              onClick={() => {
                setControlCenterOpen(false);
                setCheatSheetOpen(true);
              }}
            >
              <Keyboard size={13.5} />
              <span>단축키 가이드</span>
            </button>
            <button
              type="button"
              className="os-btn"
              onClick={() => {
                setControlCenterOpen(false);
                openApp('settings');
              }}
            >
              <Settings size={13.5} />
              <span>모든 설정</span>
            </button>
          </div>
        </section>
      )}

      {/* 3. Unified Calendar & Notification Flyout */}
      {calendarOpen && (
        <section
          className="os-popover"
          aria-label="알림 및 달력"
          onMouseDown={(e) => e.stopPropagation()}
          style={{
            position: 'fixed',
            bottom: 70,
            right: 16,
            width: 332,
            maxHeight: 'calc(100vh - 96px)',
            overflowY: 'auto',
            padding: 18,
            zIndex: 9400,
            display: 'flex',
            flexDirection: 'column',
            gap: 16,
            animation: 'popIn 0.16s var(--ease-m3-decel)',
          }}
        >
          {/* Notifications */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', marginBottom: 10 }}>
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 13, fontWeight: 700 }}>
                <Bell size={14} />
                알림
              </span>
              {notifications.length > 0 && (
                <button
                  type="button"
                  className="os-btn"
                  style={{ height: 24, fontSize: 11 }}
                  onClick={clearNotifications}
                >
                  모두 지우기
                </button>
              )}
            </div>
            <div style={{ maxHeight: 170, overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 6 }}>
              {notifications.length === 0 ? (
                <div style={{ padding: '14px 8px', textAlign: 'center', fontSize: 12, color: 'var(--text-muted)' }}>
                  새로운 알림이 없습니다
                </div>
              ) : (
                notifications.slice(0, 8).map((n) => (
                  <div
                    key={n.id}
                    style={{
                      padding: '9px 11px',
                      borderRadius: 12,
                      background: 'var(--surface-panel)',
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 600 }}>{n.title}</div>
                    <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 2 }}>
                      {n.message}
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>

          <div style={{ height: 1, background: 'var(--border-subtle)' }} />

          {/* Calendar */}
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 7, fontWeight: 700, fontSize: 13, marginBottom: 10 }}>
              <CalendarIcon size={14} />
              <span>
                {year}년 {month + 1}월
              </span>
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(7, 1fr)', gap: 4, textAlign: 'center', fontSize: 11.5 }}>
              {['일', '월', '화', '수', '목', '금', '토'].map((d) => (
                <div key={d} style={{ color: 'var(--text-muted)', fontWeight: 600, padding: '2px 0' }}>
                  {d}
                </div>
              ))}
              {calendarCells.map((day, idx) => {
                const isToday = day === now.getDate();
                return (
                  <div
                    key={idx}
                    style={{
                      height: 30,
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'center',
                      borderRadius: 999,
                      fontWeight: isToday ? 700 : 500,
                      background: isToday ? 'var(--accent)' : 'transparent',
                      color: isToday ? 'var(--accent-text)' : 'var(--text-primary)',
                    }}
                  >
                    {day ?? ''}
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      )}

      {/* 4. Unified Bottom Windows 11 + Material 3 Taskbar */}
      <nav className="os-taskbar" aria-label="작업 표시줄">
        {/* Left: Calm AetherOS brand (click = Show Desktop) */}
        <div className="tb-left">
          <button
            type="button"
            className="tb-tray-pill"
            style={{ background: 'transparent', padding: '0 10px' }}
            title="바탕화면 보기 (모든 창 최소화)"
            onClick={() => {
              closeAllPopovers();
              minimizeAllWindows();
            }}
          >
            <span style={{ fontWeight: 700, fontSize: 13, letterSpacing: '-0.02em' }}>AetherOS</span>
          </button>
        </div>

        {/* Center: Start Button + Search Pill + Pinned & Running Apps + Trash */}
        <div className="tb-center">
          <button
            type="button"
            id="btn-start-menu"
            className={`tb-start-btn ${startMenuOpen ? 'is-active' : ''}`}
            title="모든 앱 (시작 메뉴)"
            onClick={() => setStartMenuOpen(!startMenuOpen)}
          >
            <LayoutGrid size={20} />
          </button>

          <button
            type="button"
            id="btn-spotlight-trigger"
            className="tb-search-pill"
            title="검색 (Ctrl+K)"
            onClick={() => setSpotlightOpen(true)}
          >
            <Search size={14} />
            <span>검색</span>
          </button>

          {taskbarApps.map((appId) => {
            const def = APP_DEFINITIONS[appId];
            const appWindows = windows.filter((w) => w.appId === appId);
            const isRunning = appWindows.length > 0;
            const isActive = appWindows.some((w) => w.id === activeWindowId && !w.isMinimized);

            return (
              <button
                key={appId}
                type="button"
                id={`dock-app-${appId}`}
                className={`tb-icon-btn ${isActive ? 'is-active' : ''}`}
                onClick={() => {
                  closeAllPopovers();
                  handleDockClick(appId);
                }}
                onContextMenu={(e) => {
                  e.preventDefault();
                  openContextMenu(e.clientX, e.clientY - 60, [
                    {
                      id: 'launch',
                      label: def.singleton && isRunning ? `${def.name} 창 열기` : `새 ${def.name} 창`,
                      onClick: () => openApp(appId),
                    },
                  ]);
                }}
              >
                <span className="tb-tooltip">{def.name}</span>
                <AppSquircleIcon appId={appId} size={32} />
                {isRunning && <span className="tb-indicator" />}
              </button>
            );
          })}

          <div className="tb-divider" />

          <button
            type="button"
            id="dock-trash"
            className="tb-icon-btn"
            onClick={() => {
              closeAllPopovers();
              openApp('files', { initialDir: '/Trash' }, '파일 탐색기 — 휴지통');
            }}
            onContextMenu={(e) => {
              e.preventDefault();
              openContextMenu(e.clientX, e.clientY - 90, [
                {
                  id: 'open-trash',
                  label: '휴지통 열기',
                  onClick: () => openApp('files', { initialDir: '/Trash' }, '파일 탐색기 — 휴지통'),
                },
                {
                  id: 'empty-trash',
                  label: `휴지통 비우기 (${trashItems.length}개)`,
                  danger: true,
                  disabled: trashItems.length === 0,
                  onClick: () => {
                    void emptyTrash();
                  },
                },
              ]);
            }}
          >
            <span className="tb-tooltip">
              휴지통 {trashItems.length > 0 ? `(${trashItems.length})` : ''}
            </span>
            <TrashDockIcon isEmpty={trashItems.length === 0} size={32} />
          </button>
        </div>

        {/* Right: Material 3 System Tray Pills */}
        <div className="tb-right">
          <button
            type="button"
            id="btn-drive-sync"
            className="tb-tray-pill"
            title={
              driveStatus === 'synced'
                ? 'Google Drive 동기화됨'
                : driveStatus === 'expired'
                  ? '클릭하여 재연결'
                  : 'Google Drive 동기화 설정'
            }
            onClick={() => {
              if (driveStatus === 'expired' && driveClientId) {
                void driveConnect(true);
              } else {
                openApp('settings', { initialTab: 'sync' });
              }
            }}
          >
            {driveStatus === 'syncing' || driveStatus === 'connecting' ? (
              <RefreshCw size={15} className="os-spin" color="#38bdf8" />
            ) : driveStatus === 'synced' ? (
              <CloudCheck size={16} color={driveDirty ? '#fbbf24' : '#34d399'} />
            ) : driveStatus === 'conflict' || driveStatus === 'expired' ? (
              <CloudAlert size={16} color="#fbbf24" />
            ) : driveStatus === 'error' ? (
              <CloudOff size={16} color="#fb7185" />
            ) : (
              <Cloud size={16} style={{ opacity: 0.72 }} />
            )}
            {(driveStatus === 'syncing' ||
              driveStatus === 'expired' ||
              driveStatus === 'conflict') && (
              <span style={{ fontSize: 11.5 }}>
                {driveStatus === 'syncing'
                  ? '동기화'
                  : driveStatus === 'expired'
                    ? '재연결'
                    : '충돌'}
              </span>
            )}
          </button>

          <button
            type="button"
            id="btn-control-center"
            className={`tb-tray-pill ${controlCenterOpen ? 'is-active' : ''}`}
            title="빠른 설정"
            onClick={() => setControlCenterOpen(!controlCenterOpen)}
          >
            {theme === 'dark' ? <Moon size={15} /> : <Sun size={15} />}
            <SlidersHorizontal size={15} />
          </button>

          <button
            type="button"
            id="btn-clock-calendar"
            className={`tb-tray-pill ${calendarOpen ? 'is-active' : ''}`}
            style={{ padding: '0 13px', gap: 7 }}
            onClick={() => setCalendarOpen(!calendarOpen)}
          >
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', lineHeight: 1.15 }}>
              <span style={{ fontSize: 12, fontWeight: 700 }}>{timeStr}</span>
              <span style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>{dateStr}</span>
            </div>
            {unreadCount > 0 && <span className="notif-badge-dot" />}
          </button>
        </div>
      </nav>
    </>
  );
}
