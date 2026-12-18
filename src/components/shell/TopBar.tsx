import {
  Bell,
  Calendar as CalendarIcon,
  Cloud,
  CloudAlert,
  CloudCheck,
  CloudOff,
  Command,
  HardDrive,
  Keyboard,
  Layers,
  Lock,
  Moon,
  RefreshCw,
  Search,
  SlidersHorizontal,
  Smartphone,
  Sparkles,
  Sun,
  Volume2,
  VolumeX,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { APP_DEFINITIONS, DOCK_APPS, WALLPAPER_PRESETS } from '../../os/registry/apps';
import { useDriveSyncStore } from '../../os/store/useDriveSyncStore';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import { formatBytes } from '../../os/vfs/pathUtils';
import { AppSquircleIcon } from '../ui/OsIcons';

export function TopBar() {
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

  const startMenuOpen = useSystemStore((s) => s.startMenuOpen);
  const setStartMenuOpen = useSystemStore((s) => s.setStartMenuOpen);
  const setSpotlightOpen = useSystemStore((s) => s.setSpotlightOpen);
  const controlCenterOpen = useSystemStore((s) => s.controlCenterOpen);
  const setControlCenterOpen = useSystemStore((s) => s.setControlCenterOpen);
  const calendarOpen = useSystemStore((s) => s.calendarOpen);
  const setCalendarOpen = useSystemStore((s) => s.setCalendarOpen);
  const notificationCenterOpen = useSystemStore((s) => s.notificationCenterOpen);
  const setNotificationCenterOpen = useSystemStore((s) => s.setNotificationCenterOpen);
  const notifications = useSystemStore((s) => s.notifications);
  const clearNotifications = useSystemStore((s) => s.clearNotifications);
  const widgets = useSystemStore((s) => s.widgets);
  const updateWidgets = useSystemStore((s) => s.updateWidgets);
  const setCheatSheetOpen = useSystemStore((s) => s.setCheatSheetOpen);
  const setWindowSwitcherOpen = useSystemStore((s) => s.setWindowSwitcherOpen);
  const setShellMode = useSystemStore((s) => s.setShellMode);

  const windows = useWindowStore((s) => s.windows);
  const activeWindowId = useWindowStore((s) => s.activeWindowId);
  const openApp = useWindowStore((s) => s.openApp);

  const getTotalUsedBytes = useVfsStore((s) => s.getTotalUsedBytes);
  const nodes = useVfsStore((s) => s.nodes);
  void nodes;

  const driveStatus = useDriveSyncStore((s) => s.status);
  const driveClientId = useDriveSyncStore((s) => s.clientId);
  const driveConnect = useDriveSyncStore((s) => s.connect);
  const driveDirty = useDriveSyncStore((s) => s.isDirty);

  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(timer);
  }, []);

  const activeWin = windows.find((w) => w.id === activeWindowId && !w.isMinimized);
  const activeAppName = activeWin ? APP_DEFINITIONS[activeWin.appId].name : '바탕화면';
  const unreadCount = notifications.filter((n) => !n.read).length;

  const dateStr = now.toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'short',
  });
  const timeStr = now.toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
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

  return (
    <>
      <header className="os-topbar" role="banner">
        <div className="topbar-group">
          <button
            type="button"
            id="btn-start-menu"
            className={`topbar-btn topbar-brand ${startMenuOpen ? 'is-active' : ''}`}
            onClick={() => setStartMenuOpen(!startMenuOpen)}
          >
            <Command size={14} />
            <span>AetherOS</span>
          </button>
          <span style={{ opacity: 0.35 }}>|</span>
          <span className="topbar-app-name" style={{ padding: '0 6px' }}>
            {activeAppName}
          </span>
        </div>

        <div className="topbar-group">
          <button
            type="button"
            id="btn-spotlight-trigger"
            className="topbar-btn"
            title="Spotlight 검색 (Ctrl+K)"
            onClick={() => setSpotlightOpen(true)}
          >
            <Search size={13.5} />
            <span style={{ opacity: 0.82 }}>검색</span>
            <kbd
              style={{
                fontSize: 10.5,
                padding: '1px 5px',
                borderRadius: 4,
                background: 'rgba(148,163,184,0.2)',
                fontFamily: 'var(--font-mono)',
              }}
            >
              ⌘K
            </kbd>
          </button>

          {windows.length > 0 && (
            <button
              type="button"
              id="btn-window-switcher"
              className="topbar-btn"
              title="열린 창 전환기 (Alt+`)"
              onClick={() => setWindowSwitcherOpen(true)}
            >
              <Layers size={13.5} />
            </button>
          )}

          <button
            type="button"
            id="btn-cheatsheet"
            className="topbar-btn"
            title="단축키 & 명령어 가이드 (F1)"
            onClick={() => setCheatSheetOpen(true)}
          >
            <Keyboard size={13.5} />
          </button>

          <button
            type="button"
            id="btn-drive-sync"
            className="topbar-btn"
            title={
              driveStatus === 'synced'
                ? 'Google Drive 실시간 동기화됨 (설정 열기)'
                : driveStatus === 'syncing' || driveStatus === 'connecting'
                  ? 'Google Drive 동기화 중...'
                  : driveStatus === 'conflict'
                    ? '동기화 충돌 감지됨 — 확인 필요'
                    : driveStatus === 'expired'
                      ? 'Google 로그인 만료됨 — 클릭하여 빠른 재연결'
                      : driveStatus === 'error'
                        ? 'Google Drive 동기화 오류 — 클릭하여 확인'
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
              <>
                <RefreshCw size={13} className="os-spin" color="#38bdf8" />
                <span style={{ fontSize: 11.5, color: '#38bdf8' }}>동기화 중</span>
              </>
            ) : driveStatus === 'synced' ? (
              <>
                <CloudCheck size={14} color={driveDirty ? '#fbbf24' : '#34d399'} />
                <span style={{ fontSize: 11.5, opacity: 0.9 }}>
                  {driveDirty ? '저장 대기' : '동기화됨'}
                </span>
              </>
            ) : driveStatus === 'conflict' ? (
              <>
                <CloudAlert size={14} color="#fbbf24" />
                <span style={{ fontSize: 11.5, color: '#fbbf24' }}>충돌 확인</span>
              </>
            ) : driveStatus === 'expired' ? (
              <>
                <CloudAlert size={14} color="#fbbf24" />
                <span style={{ fontSize: 11.5, color: '#fbbf24' }}>재연결</span>
              </>
            ) : driveStatus === 'error' ? (
              <>
                <CloudOff size={14} color="#fb7185" />
                <span style={{ fontSize: 11.5, color: '#fb7185' }}>오류</span>
              </>
            ) : (
              <Cloud size={14} style={{ opacity: driveClientId ? 0.85 : 0.55 }} />
            )}
          </button>

          <button
            type="button"
            id="btn-control-center"
            className={`topbar-btn ${controlCenterOpen ? 'is-active' : ''}`}
            title="제어 센터"
            onClick={() => setControlCenterOpen(!controlCenterOpen)}
          >
            <SlidersHorizontal size={13.5} />
          </button>

          <button
            type="button"
            id="btn-notifications"
            className={`topbar-btn ${notificationCenterOpen ? 'is-active' : ''}`}
            title="알림 센터"
            onClick={() => setNotificationCenterOpen(!notificationCenterOpen)}
          >
            <Bell size={13.5} />
            {unreadCount > 0 && <span className="notif-badge-dot" />}
          </button>

          <button
            type="button"
            id="btn-clock-calendar"
            className={`topbar-btn ${calendarOpen ? 'is-active' : ''}`}
            onClick={() => setCalendarOpen(!calendarOpen)}
          >
            <span>{dateStr}</span>
            <span style={{ fontWeight: 600 }}>{timeStr}</span>
          </button>
        </div>
      </header>

      {/* Start / System Menu Popover */}
      {startMenuOpen && (
        <div
          className="os-popover"
          style={{
            position: 'fixed',
            top: 40,
            left: 10,
            width: 310,
            padding: 12,
            zIndex: 9400,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              padding: '6px 8px 12px',
              borderBottom: '1px solid var(--border-subtle)',
              marginBottom: 8,
            }}
          >
            <div>
              <div style={{ fontWeight: 700, fontSize: 13.5 }}>{username}</div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                로컬 VFS 사용량: {formatBytes(getTotalUsedBytes())}
              </div>
            </div>
            <button
              type="button"
              className="os-btn"
              title="화면 잠금"
              onClick={() => lockScreen()}
            >
              <Lock size={13} />
              <span>잠금</span>
            </button>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(3, 1fr)',
              gap: 6,
            }}
          >
            {DOCK_APPS.map((appId) => (
              <button
                key={appId}
                type="button"
                onClick={() => {
                  openApp(appId);
                  setStartMenuOpen(false);
                }}
                style={{
                  display: 'flex',
                  flexDirection: 'column',
                  alignItems: 'center',
                  gap: 6,
                  padding: '10px 6px',
                  border: 'none',
                  borderRadius: 10,
                  background: 'transparent',
                  color: 'var(--text-primary)',
                  cursor: 'pointer',
                }}
                onMouseEnter={(e) =>
                  (e.currentTarget.style.background = 'var(--surface-panel-hover)')
                }
                onMouseLeave={(e) => (e.currentTarget.style.background = 'transparent')}
              >
                <AppSquircleIcon appId={appId} size={38} />
                <span style={{ fontSize: 11.5, fontWeight: 500 }}>
                  {APP_DEFINITIONS[appId].name}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Control Center Popover */}
      {controlCenterOpen && (
        <div
          className="os-popover"
          style={{
            position: 'fixed',
            top: 40,
            right: 90,
            width: 296,
            padding: 14,
            zIndex: 9400,
            display: 'flex',
            flexDirection: 'column',
            gap: 12,
          }}
        >
          <div style={{ fontSize: 12.5, fontWeight: 700 }}>빠른 제어 센터</div>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
            <button
              type="button"
              className={`os-btn ${theme === 'dark' ? 'os-btn-primary' : ''}`}
              style={{ height: 38, justifyContent: 'flex-start', padding: '0 12px' }}
              onClick={toggleTheme}
            >
              {theme === 'dark' ? <Moon size={14} /> : <Sun size={14} />}
              <span>{theme === 'dark' ? '다크 모드' : '라이트 모드'}</span>
            </button>

            <button
              type="button"
              className={`os-btn ${glassBlur ? 'os-btn-primary' : ''}`}
              style={{ height: 38, justifyContent: 'flex-start', padding: '0 12px' }}
              onClick={() => setGlassBlur(!glassBlur)}
            >
              <Sparkles size={14} />
              <span>유리 블러</span>
            </button>

            <button
              type="button"
              className={`os-btn ${soundEnabled ? 'os-btn-primary' : ''}`}
              style={{ height: 38, justifyContent: 'flex-start', padding: '0 12px' }}
              onClick={() => setSoundEnabled(!soundEnabled)}
            >
              {soundEnabled ? <Volume2 size={14} /> : <VolumeX size={14} />}
              <span>효과음</span>
            </button>

            <button
              type="button"
              className="os-btn"
              style={{ height: 38, justifyContent: 'flex-start', padding: '0 12px' }}
              onClick={() => {
                setShellMode('mobile');
                setControlCenterOpen(false);
              }}
            >
              <Smartphone size={14} />
              <span>모바일 모드</span>
            </button>

            <button
              type="button"
              className="os-btn"
              style={{ height: 38, justifyContent: 'flex-start', padding: '0 12px' }}
              onClick={() => {
                openApp('settings');
                setControlCenterOpen(false);
              }}
            >
              <HardDrive size={14} />
              <span>백업/설정</span>
            </button>
          </div>

          <div>
            <div
              style={{
                fontSize: 11.5,
                color: 'var(--text-secondary)',
                marginBottom: 7,
                fontWeight: 600,
              }}
            >
              바탕화면 위젯 표시
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              <button
                type="button"
                className={`os-btn ${widgets.showClock ? 'os-btn-primary' : ''}`}
                onClick={() => updateWidgets({ showClock: !widgets.showClock })}
              >
                시계
              </button>
              <button
                type="button"
                className={`os-btn ${widgets.showPomodoro ? 'os-btn-primary' : ''}`}
                onClick={() => updateWidgets({ showPomodoro: !widgets.showPomodoro })}
              >
                뽀모도로
              </button>
              <button
                type="button"
                className={`os-btn ${widgets.showTodo ? 'os-btn-primary' : ''}`}
                onClick={() => updateWidgets({ showTodo: !widgets.showTodo })}
              >
                할 일
              </button>
            </div>
          </div>

          <div>
            <div
              style={{
                fontSize: 11.5,
                color: 'var(--text-secondary)',
                marginBottom: 7,
                fontWeight: 600,
              }}
            >
              배경화면 빠른 전환
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 6 }}>
              {WALLPAPER_PRESETS.map((wp) => (
                <button
                  key={wp.id}
                  type="button"
                  onClick={() => setWallpaper(wp.url)}
                  style={{
                    height: 48,
                    borderRadius: 8,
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
        </div>
      )}

      {/* Notification Center Popover */}
      {notificationCenterOpen && (
        <div
          className="os-popover"
          style={{
            position: 'fixed',
            top: 40,
            right: 48,
            width: 320,
            maxHeight: 420,
            padding: 14,
            zIndex: 9400,
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
            <span style={{ fontWeight: 700, fontSize: 13 }}>알림 센터</span>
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

          <div style={{ overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: 7 }}>
            {notifications.length === 0 ? (
              <div
                style={{
                  padding: '28px 12px',
                  textAlign: 'center',
                  fontSize: 12.5,
                  color: 'var(--text-muted)',
                }}
              >
                새로운 알림이 없습니다
              </div>
            ) : (
              notifications.map((n) => (
                <div
                  key={n.id}
                  style={{
                    padding: '9px 11px',
                    borderRadius: 9,
                    background: 'var(--surface-panel)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 600 }}>{n.title}</div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: 'var(--text-secondary)',
                      marginTop: 3,
                    }}
                  >
                    {n.message}
                  </div>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Calendar Popover */}
      {calendarOpen && (
        <div
          className="os-popover"
          style={{
            position: 'fixed',
            top: 40,
            right: 10,
            width: 274,
            padding: 14,
            zIndex: 9400,
          }}
        >
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 8,
              fontWeight: 700,
              fontSize: 13.5,
              marginBottom: 10,
            }}
          >
            <CalendarIcon size={15} />
            <span>
              {year}년 {month + 1}월
            </span>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(7, 1fr)',
              gap: 4,
              textAlign: 'center',
              fontSize: 11.5,
            }}
          >
            {['일', '월', '화', '수', '목', '금', '토'].map((d) => (
              <div key={d} style={{ color: 'var(--text-muted)', fontWeight: 600, padding: '3px 0' }}>
                {d}
              </div>
            ))}
            {calendarCells.map((day, idx) => {
              const isToday = day === now.getDate();
              return (
                <div
                  key={idx}
                  style={{
                    height: 28,
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    borderRadius: 7,
                    fontWeight: isToday ? 700 : 500,
                    background: isToday ? 'var(--accent)' : 'transparent',
                    color: isToday ? '#ffffff' : 'var(--text-primary)',
                  }}
                >
                  {day ?? ''}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </>
  );
}
