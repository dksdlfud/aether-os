import {
  CheckSquare,
  Cloud,
  CloudAlert,
  CloudCheck,
  Home,
  Layers,
  Lock,
  Monitor,
  RefreshCw,
  Search,
  Square as SquareIcon,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { ALL_APPS, APP_CATEGORIES, APP_DEFINITIONS } from '../../os/registry/apps';
import { useDriveSyncStore } from '../../os/store/useDriveSyncStore';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { WindowInstance } from '../../os/types';
import { AppSquircleIcon } from '../ui/OsIcons';

export function MobileShell({
  renderApp,
}: {
  renderApp: (win: WindowInstance) => React.ReactNode;
}) {
  const username = useSystemStore((s) => s.username);
  const notes = useSystemStore((s) => s.notes);
  const updateNote = useSystemStore((s) => s.updateNote);
  const setSpotlightOpen = useSystemStore((s) => s.setSpotlightOpen);
  const lockScreen = useSystemStore((s) => s.lockScreen);
  const setShellMode = useSystemStore((s) => s.setShellMode);

  const driveStatus = useDriveSyncStore((s) => s.status);
  const driveConnect = useDriveSyncStore((s) => s.connect);

  const windows = useWindowStore((s) => s.windows);
  const activeWindowId = useWindowStore((s) => s.activeWindowId);
  const openApp = useWindowStore((s) => s.openApp);
  const focusWindow = useWindowStore((s) => s.focusWindow);
  const minimizeWindow = useWindowStore((s) => s.minimizeWindow);
  const closeWindow = useWindowStore((s) => s.closeWindow);

  const [showSwitcher, setShowSwitcher] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = setInterval(() => setNow(new Date()), 15_000);
    return () => clearInterval(t);
  }, []);

  const activeWin =
    windows.find((w) => w.id === activeWindowId && !w.isMinimized) ?? null;
  const primaryNote = notes[0];

  const timeStr = now.toLocaleTimeString('ko-KR', {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  });
  const dateStr = now.toLocaleDateString('ko-KR', {
    month: 'long',
    day: 'numeric',
    weekday: 'long',
  });

  return (
    <div
      className="mobile-shell"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 10,
        display: 'flex',
        flexDirection: 'column',
      }}
    >
      {/* Mobile Status Bar */}
      <header
        className="os-topbar"
        style={{ position: 'relative', height: 38, padding: '0 14px', flexShrink: 0 }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700 }}>
          <span>{timeStr}</span>
          <span style={{ fontSize: 11.5, opacity: 0.7, fontWeight: 500 }}>AetherOS</span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          <button
            type="button"
            className="topbar-btn"
            onClick={() => {
              if (driveStatus === 'expired') {
                void driveConnect(true);
              } else {
                openApp('settings', { initialTab: 'sync' });
              }
            }}
            title="Google Drive 동기화"
          >
            {driveStatus === 'syncing' || driveStatus === 'connecting' ? (
              <RefreshCw size={13.5} className="os-spin" color="#38bdf8" />
            ) : driveStatus === 'synced' ? (
              <CloudCheck size={14} color="#34d399" />
            ) : driveStatus === 'expired' || driveStatus === 'conflict' ? (
              <CloudAlert size={14} color="#fbbf24" />
            ) : (
              <Cloud size={14} />
            )}
          </button>

          <button
            type="button"
            className="topbar-btn"
            onClick={() => setSpotlightOpen(true)}
            title="Spotlight 검색"
          >
            <Search size={14} />
          </button>

          <button
            type="button"
            className="topbar-btn"
            onClick={() => setShellMode('desktop')}
            title="데스크톱 창 모드로 전환"
          >
            <Monitor size={14} />
          </button>

          <button
            type="button"
            className="topbar-btn"
            onClick={() => lockScreen()}
            title="잠금"
          >
            <Lock size={13.5} />
          </button>
        </div>
      </header>

      {/* Main Mobile Viewport: Home Launcher OR Fullscreen Active App */}
      {!activeWin ? (
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '20px 18px 28px',
            display: 'flex',
            flexDirection: 'column',
            gap: 20,
          }}
        >
          {/* Mobile Hero Clock & Quick Todo Card */}
          <div
            className="os-glass"
            style={{
              borderRadius: 20,
              padding: '18px 20px',
              boxShadow: '0 14px 32px rgba(0,0,0,0.28)',
            }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'baseline' }}>
              <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: '-0.04em', fontFamily: 'var(--font-mono)' }}>
                {timeStr}
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', fontWeight: 600 }}>
                {username}
              </div>
            </div>
            <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 2 }}>
              {dateStr}
            </div>

            {primaryNote && primaryNote.todos.length > 0 && (
              <div
                style={{
                  marginTop: 14,
                  paddingTop: 12,
                  borderTop: '1px solid var(--border-subtle)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 6,
                }}
              >
                {primaryNote.todos.slice(0, 3).map((td) => (
                  <button
                    key={td.id}
                    type="button"
                    onClick={() =>
                      updateNote(primaryNote.id, {
                        todos: primaryNote.todos.map((t) =>
                          t.id === td.id ? { ...t, done: !t.done } : t
                        ),
                      })
                    }
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 8,
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-primary)',
                      fontSize: 12.5,
                      padding: '2px 0',
                      textAlign: 'left',
                      cursor: 'pointer',
                    }}
                  >
                    {td.done ? (
                      <CheckSquare size={14} color="var(--accent)" />
                    ) : (
                      <SquareIcon size={14} style={{ opacity: 0.55 }} />
                    )}
                    <span
                      style={{
                        textDecoration: td.done ? 'line-through' : 'none',
                        opacity: td.done ? 0.55 : 0.95,
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {td.text}
                    </span>
                  </button>
                ))}
              </div>
            )}
          </div>

          {/* Categorized Mobile App Launcher */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 18 }}>
            {APP_CATEGORIES.map((cat) => {
              const catApps = ALL_APPS.filter((id) => APP_DEFINITIONS[id].category === cat.id);
              return (
                <div
                  key={cat.id}
                  className="os-glass"
                  style={{ borderRadius: 22, padding: '14px 14px 16px' }}
                >
                  <div style={{ fontSize: 12.5, fontWeight: 700, marginBottom: 12, paddingLeft: 4 }}>
                    {cat.label}
                  </div>
                  <div
                    style={{
                      display: 'grid',
                      gridTemplateColumns: 'repeat(4, minmax(0, 1fr))',
                      gap: '12px 8px',
                    }}
                  >
                    {catApps.map((appId) => {
                      const def = APP_DEFINITIONS[appId];
                      return (
                        <button
                          key={appId}
                          type="button"
                          onClick={() => {
                            setShowSwitcher(false);
                            openApp(appId);
                          }}
                          style={{
                            display: 'flex',
                            flexDirection: 'column',
                            alignItems: 'center',
                            gap: 6,
                            border: 'none',
                            background: 'transparent',
                            color: 'var(--text-primary)',
                            cursor: 'pointer',
                            padding: '4px 2px',
                          }}
                        >
                          <AppSquircleIcon appId={appId} size={46} />
                          <span style={{ fontSize: 11.5, fontWeight: 600, textAlign: 'center' }}>
                            {def.shortName}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      ) : (
        <div
          style={{
            flex: 1,
            minHeight: 0,
            display: 'flex',
            flexDirection: 'column',
            background: 'var(--surface-window)',
          }}
        >
          {/* Fullscreen Mobile App Header */}
          <div
            style={{
              height: 40,
              padding: '0 12px',
              background: 'var(--surface-titlebar)',
              borderBottom: '1px solid var(--border-subtle)',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexShrink: 0,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: 8, fontWeight: 700, fontSize: 13 }}>
              <AppSquircleIcon appId={activeWin.appId} size={20} />
              <span>{activeWin.title}</span>
            </div>
            <button
              type="button"
              className="win-tool-btn"
              onClick={() => closeWindow(activeWin.id)}
              title="앱 종료"
            >
              <X size={15} />
            </button>
          </div>

          <div style={{ flex: 1, minHeight: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            {renderApp({
              ...activeWin,
              width: typeof window !== 'undefined' ? window.innerWidth : 420,
              height: typeof window !== 'undefined' ? window.innerHeight - 126 : 700,
            })}
          </div>
        </div>
      )}

      {/* Multitasking App Switcher Sheet */}
      {showSwitcher && (
        <div
          className="spotlight-backdrop"
          style={{ alignItems: 'flex-end', padding: 12 }}
          onClick={() => setShowSwitcher(false)}
        >
          <div
            className="os-popover"
            onClick={(e) => e.stopPropagation()}
            style={{
              width: '100%',
              maxWidth: 480,
              margin: '0 auto 54px',
              padding: 16,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 13, fontWeight: 700 }}>실행 중인 앱 ({windows.length})</div>
            {windows.length === 0 ? (
              <div style={{ fontSize: 12.5, color: 'var(--text-muted)', padding: '12px 0' }}>
                열려 있는 앱이 없습니다
              </div>
            ) : (
              windows.map((w) => (
                <div
                  key={w.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '8px 10px',
                    borderRadius: 10,
                    background: 'var(--surface-panel)',
                  }}
                >
                  <button
                    type="button"
                    onClick={() => {
                      focusWindow(w.id);
                      setShowSwitcher(false);
                    }}
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      gap: 10,
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-primary)',
                      fontWeight: 600,
                      fontSize: 13,
                      cursor: 'pointer',
                    }}
                  >
                    <AppSquircleIcon appId={w.appId} size={28} />
                    <span>{w.title}</span>
                  </button>
                  <button
                    type="button"
                    className="win-tool-btn"
                    onClick={() => closeWindow(w.id)}
                  >
                    <X size={14} />
                  </button>
                </div>
              ))
            )}
          </div>
        </div>
      )}

      {/* Bottom Mobile Navigation Bar */}
      <nav
        className="os-topbar"
        style={{
          position: 'relative',
          top: 'auto',
          height: 48,
          justifyContent: 'space-around',
          borderTop: '1px solid var(--border-subtle)',
          borderBottom: 'none',
          flexShrink: 0,
        }}
      >
        <button
          type="button"
          className="topbar-btn"
          onClick={() => {
            setShowSwitcher(false);
            if (activeWin) minimizeWindow(activeWin.id);
          }}
        >
          <Home size={16} />
          <span>홈 화면</span>
        </button>

        <button
          type="button"
          className="topbar-btn"
          onClick={() => setShowSwitcher(!showSwitcher)}
        >
          <Layers size={16} />
          <span>멀티태스킹 ({windows.length})</span>
        </button>
      </nav>
    </div>
  );
}
