import React, { useRef, useState } from 'react';
import { TOPBAR_HEIGHT, useWindowStore } from '../../os/store/useWindowStore';
import type { SnapZone, WindowInstance } from '../../os/types';
import { AppSquircleIcon } from '../ui/OsIcons';

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

function detectSnapZone(clientX: number, clientY: number): SnapZone {
  const vw = window.innerWidth;
  const vh = window.innerHeight - 78;
  const edge = 20;
  const corner = 72;

  if (clientX <= edge && clientY <= TOPBAR_HEIGHT + corner) return 'tl';
  if (clientX >= vw - edge && clientY <= TOPBAR_HEIGHT + corner) return 'tr';
  if (clientX <= edge && clientY >= vh - corner) return 'bl';
  if (clientX >= vw - edge && clientY >= vh - corner) return 'br';
  if (clientY <= TOPBAR_HEIGHT + 8) return 'top';
  if (clientX <= edge) return 'left';
  if (clientX >= vw - edge) return 'right';
  return null;
}

export function WindowFrame({
  win,
  children,
}: {
  win: WindowInstance;
  children: React.ReactNode;
}) {
  const activeWindowId = useWindowStore((s) => s.activeWindowId);
  const restoringWindowId = useWindowStore((s) => s.restoringWindowId);
  const spaces = useWindowStore((s) => s.spaces);
  const activeSpaceId = useWindowStore((s) => s.activeSpaceId);
  const stageManagerEnabled = useWindowStore((s) => s.stageManagerEnabled);
  const focusWindow = useWindowStore((s) => s.focusWindow);
  const closeWindow = useWindowStore((s) => s.closeWindow);
  const minimizeWindow = useWindowStore((s) => s.minimizeWindow);
  const toggleMaximize = useWindowStore((s) => s.toggleMaximize);
  const updateWindowBounds = useWindowStore((s) => s.updateWindowBounds);
  const snapWindow = useWindowStore((s) => s.snapWindow);
  const unsnapWindowOnDrag = useWindowStore((s) => s.unsnapWindowOnDrag);
  const setActiveSnapPreview = useWindowStore((s) => s.setActiveSnapPreview);
  const moveWindowToSpace = useWindowStore((s) => s.moveWindowToSpace);

  const [isDragging, setIsDragging] = useState(false);
  const [tilePopoverOpen, setTilePopoverOpen] = useState(false);
  const tileHoverTimerRef = useRef<number | null>(null);

  const dragOriginRef = useRef<{
    startX: number;
    startY: number;
    winX: number;
    winY: number;
    wasSnapped: boolean;
  } | null>(null);

  const fallbackSpaceId = spaces[0]?.id ?? 'space-1';
  const winSpaceId = win.spaceId || fallbackSpaceId;
  const isInActiveSpace = winSpaceId === activeSpaceId;
  const isHiddenByStage =
    stageManagerEnabled && isInActiveSpace && !win.isMinimized && activeWindowId !== win.id;
  const isWindowHidden = win.isMinimized || !isInActiveSpace || isHiddenByStage;

  const isFocused = activeWindowId === win.id && !isWindowHidden;
  const isRestoringGenie = restoringWindowId === win.id;

  const setGlobalDragging = (active: boolean) => {
    setIsDragging(active);
    document.body.classList.toggle('os-window-dragging', active);
  };

  const openTileMenuDelayed = () => {
    if (tileHoverTimerRef.current) window.clearTimeout(tileHoverTimerRef.current);
    tileHoverTimerRef.current = window.setTimeout(() => setTilePopoverOpen(true), 240);
  };

  const closeTileMenuSoon = () => {
    if (tileHoverTimerRef.current) window.clearTimeout(tileHoverTimerRef.current);
    tileHoverTimerRef.current = window.setTimeout(() => setTilePopoverOpen(false), 180);
  };

  const handleTitleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button') || (e.target as HTMLElement).closest('.mac-tile-popover')) return;
    e.preventDefault();
    focusWindow(win.id);

    dragOriginRef.current = {
      startX: e.clientX,
      startY: e.clientY,
      winX: win.x,
      winY: win.y,
      wasSnapped: Boolean(win.isMaximized || win.snapZone),
    };
    setGlobalDragging(true);
    let currentZone: SnapZone = null;

    const onMove = (ev: MouseEvent) => {
      const origin = dragOriginRef.current;
      if (!origin) return;

      const dx = ev.clientX - origin.startX;
      const dy = ev.clientY - origin.startY;

      if (origin.wasSnapped && Math.hypot(dx, dy) > 8) {
        const unsnapped = unsnapWindowOnDrag(win.id, ev.clientX, ev.clientY);
        if (unsnapped) {
          origin.wasSnapped = false;
          origin.startX = ev.clientX;
          origin.startY = ev.clientY;
          origin.winX = unsnapped.x;
          origin.winY = unsnapped.y;
          return;
        }
      }

      if (!origin.wasSnapped) {
        const nextX = Math.max(-win.width + 120, Math.min(window.innerWidth - 120, origin.winX + dx));
        const nextY = Math.max(TOPBAR_HEIGHT, Math.min(window.innerHeight - 96, origin.winY + dy));
        updateWindowBounds(win.id, { x: nextX, y: nextY });

        const detected = detectSnapZone(ev.clientX, ev.clientY);
        if (detected !== currentZone) {
          currentZone = detected;
          setActiveSnapPreview(detected);
        }
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setGlobalDragging(false);
      dragOriginRef.current = null;
      if (currentZone) {
        snapWindow(win.id, currentZone);
      } else {
        setActiveSnapPreview(null);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const startResize = (dir: ResizeDir) => (e: React.MouseEvent) => {
    if (e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();
    focusWindow(win.id);

    const startX = e.clientX;
    const startY = e.clientY;
    const init = { x: win.x, y: win.y, width: win.width, height: win.height };
    setGlobalDragging(true);

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;

      let { x, y, width, height } = init;

      if (dir.includes('e')) {
        width = Math.max(win.minWidth, init.width + dx);
      }
      if (dir.includes('s')) {
        height = Math.max(win.minHeight, init.height + dy);
      }
      if (dir.includes('w')) {
        const candidateW = init.width - dx;
        if (candidateW >= win.minWidth) {
          width = candidateW;
          x = init.x + dx;
        }
      }
      if (dir.includes('n')) {
        const candidateH = init.height - dy;
        const candidateY = init.y + dy;
        if (candidateH >= win.minHeight && candidateY >= TOPBAR_HEIGHT) {
          height = candidateH;
          y = candidateY;
        }
      }

      updateWindowBounds(win.id, { x, y, width, height });
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setGlobalDragging(false);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const dirs: ResizeDir[] = ['n', 's', 'e', 'w', 'ne', 'nw', 'se', 'sw'];

  return (
    <section
      id={`os-window-${win.id}`}
      aria-label={win.title}
      aria-hidden={isWindowHidden || undefined}
      className={`os-window mac-window ${isFocused ? 'is-focused' : ''} ${
        win.isMaximized ? 'is-maximized' : ''
      } ${win.snapZone ? 'is-snapped' : ''} ${isDragging ? 'is-dragging' : ''}`}
      style={{
        display: isWindowHidden ? 'none' : 'flex',
        visibility: isRestoringGenie ? 'hidden' : 'visible',
        left: win.x,
        top: win.y,
        width: win.width,
        height: win.height,
        zIndex: win.zIndex,
      }}
      onMouseDown={() => focusWindow(win.id)}
    >
      {/* 8-Direction Resize Handles */}
      {!win.isMaximized &&
        dirs.map((dir) => (
          <div
            key={dir}
            className={`resize-handle rh-${dir}`}
            onMouseDown={startResize(dir)}
          />
        ))}

      {/* Authentic macOS Sonoma Traffic-Light Titlebar */}
      <header
        className="window-titlebar mac-titlebar"
        onMouseDown={handleTitleMouseDown}
        onDoubleClick={() => toggleMaximize(win.id)}
      >
        <div className="mac-traffic-lights">
          <button
            type="button"
            id={`btn-close-${win.id}`}
            className="mac-tl-btn is-close"
            title="닫기"
            aria-label="닫기"
            onClick={(e) => {
              e.stopPropagation();
              closeWindow(win.id);
            }}
          >
            <svg viewBox="0 0 8 8" width="7" height="7" aria-hidden="true">
              <path d="M1.2 1.2L6.8 6.8M6.8 1.2L1.2 6.8" stroke="currentColor" strokeWidth="1.4" strokeLinecap="round" />
            </svg>
          </button>

          <button
            type="button"
            id={`btn-min-${win.id}`}
            className="mac-tl-btn is-min"
            title="최소화 (Genie)"
            aria-label="최소화"
            onClick={(e) => {
              e.stopPropagation();
              minimizeWindow(win.id);
            }}
          >
            <svg viewBox="0 0 8 8" width="7" height="7" aria-hidden="true">
              <path d="M1 4H7" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" />
            </svg>
          </button>

          <div
            style={{ position: 'relative', display: 'inline-flex' }}
            onMouseEnter={openTileMenuDelayed}
            onMouseLeave={closeTileMenuSoon}
          >
            <button
              type="button"
              id={`btn-max-${win.id}`}
              className="mac-tl-btn is-max"
              title={win.isMaximized ? '원래 크기로' : '확대 / 타일 배치'}
              aria-label="확대"
              onClick={(e) => {
                e.stopPropagation();
                setTilePopoverOpen(false);
                toggleMaximize(win.id);
              }}
            >
              <svg viewBox="0 0 8 8" width="7" height="7" aria-hidden="true">
                <path d="M1.3 4.8V1.3H4.8M6.7 3.2V6.7H3.2" stroke="currentColor" strokeWidth="1.35" strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </svg>
            </button>

            {tilePopoverOpen && (
              <div
                className="os-popover mac-tile-popover"
                onMouseEnter={() => {
                  if (tileHoverTimerRef.current) window.clearTimeout(tileHoverTimerRef.current);
                }}
                onMouseLeave={closeTileMenuSoon}
                onMouseDown={(e) => e.stopPropagation()}
              >
                <div style={{ fontSize: 10.5, fontWeight: 700, color: 'var(--text-muted)', padding: '2px 6px 6px' }}>
                  윈도우 이동 및 크기 조절
                </div>
                <div style={{ display: 'grid', gridTemplateColumns: 'repeat(3, 1fr)', gap: 5 }}>
                  {(
                    [
                      ['left', '좌측'],
                      ['top', '전체'],
                      ['right', '우측'],
                    ] as const
                  ).map(([zone, label]) => (
                    <button
                      key={zone}
                      type="button"
                      className="mac-tile-btn"
                      onClick={() => {
                        snapWindow(win.id, zone);
                        setTilePopoverOpen(false);
                      }}
                    >
                      <span className={`mac-tile-preview is-${zone}`} />
                      <span>{label}</span>
                    </button>
                  ))}
                </div>

                {spaces.length > 1 && (
                  <>
                    <div
                      style={{
                        fontSize: 10.5,
                        fontWeight: 700,
                        color: 'var(--text-muted)',
                        padding: '8px 6px 4px',
                        marginTop: 6,
                        borderTop: '1px solid var(--border-subtle)',
                      }}
                    >
                      다른 Space로 이동
                    </div>
                    <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4 }}>
                      {spaces.map((sp, idx) => {
                        const isHere = sp.id === winSpaceId;
                        return (
                          <button
                            key={sp.id}
                            type="button"
                            disabled={isHere}
                            className="mac-tile-btn"
                            style={{
                              flexDirection: 'row',
                              padding: '4px 7px',
                              fontSize: 10.5,
                              opacity: isHere ? 0.45 : 1,
                            }}
                            onClick={() => {
                              moveWindowToSpace(win.id, sp.id);
                              setTilePopoverOpen(false);
                            }}
                          >
                            <span>
                              {idx + 1}. {sp.name}
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="mac-window-title-center">
          <AppSquircleIcon appId={win.appId} size={16} />
          <span>{win.title}</span>
        </div>

        <div style={{ width: 68, flexShrink: 0 }} />
      </header>

      {/* Window App Content */}
      <div className="window-body">{children}</div>
    </section>
  );
}
