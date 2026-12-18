import { Columns2, Maximize2, Minus, PanelLeft, PanelRight, X } from 'lucide-react';
import React, { useRef, useState } from 'react';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { SnapZone, WindowInstance } from '../../os/types';
import { AppSquircleIcon } from '../ui/OsIcons';

type ResizeDir = 'n' | 's' | 'e' | 'w' | 'ne' | 'nw' | 'se' | 'sw';

function detectSnapZone(clientX: number, clientY: number): SnapZone {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const edge = 20;
  const corner = 72;

  if (clientX <= edge && clientY <= 34 + corner) return 'tl';
  if (clientX >= vw - edge && clientY <= 34 + corner) return 'tr';
  if (clientX <= edge && clientY >= vh - corner) return 'bl';
  if (clientX >= vw - edge && clientY >= vh - corner) return 'br';
  if (clientY <= 38) return 'top';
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
  const focusWindow = useWindowStore((s) => s.focusWindow);
  const closeWindow = useWindowStore((s) => s.closeWindow);
  const minimizeWindow = useWindowStore((s) => s.minimizeWindow);
  const toggleMaximize = useWindowStore((s) => s.toggleMaximize);
  const updateWindowBounds = useWindowStore((s) => s.updateWindowBounds);
  const snapWindow = useWindowStore((s) => s.snapWindow);
  const unsnapWindowOnDrag = useWindowStore((s) => s.unsnapWindowOnDrag);
  const setActiveSnapPreview = useWindowStore((s) => s.setActiveSnapPreview);

  const [isDragging, setIsDragging] = useState(false);
  const dragOriginRef = useRef<{
    startX: number;
    startY: number;
    winX: number;
    winY: number;
    wasSnapped: boolean;
  } | null>(null);

  const isFocused = activeWindowId === win.id && !win.isMinimized;

  const setGlobalDragging = (active: boolean) => {
    setIsDragging(active);
    document.body.classList.toggle('os-window-dragging', active);
  };

  const handleTitleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('button')) return;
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
        const nextY = Math.max(34, Math.min(window.innerHeight - 80, origin.winY + dy));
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
        if (candidateH >= win.minHeight && candidateY >= 34) {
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
      aria-hidden={win.isMinimized || undefined}
      className={`os-window ${isFocused ? 'is-focused' : ''} ${win.snapZone ? 'is-snapped' : ''} ${
        isDragging ? 'is-dragging' : ''
      }`}
      style={{
        display: win.isMinimized ? 'none' : 'flex',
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

      {/* Window Titlebar */}
      <header
        className="window-titlebar"
        onMouseDown={handleTitleMouseDown}
        onDoubleClick={() => toggleMaximize(win.id)}
      >
        <div className="traffic-lights">
          <button
            type="button"
            id={`btn-close-${win.id}`}
            className="traffic-btn traffic-close"
            title="닫기"
            onClick={(e) => {
              e.stopPropagation();
              closeWindow(win.id);
            }}
          >
            <X size={8.5} strokeWidth={3} />
          </button>
          <button
            type="button"
            id={`btn-min-${win.id}`}
            className="traffic-btn traffic-min"
            title="최소화"
            onClick={(e) => {
              e.stopPropagation();
              minimizeWindow(win.id);
            }}
          >
            <Minus size={8.5} strokeWidth={3} />
          </button>
          <button
            type="button"
            id={`btn-max-${win.id}`}
            className="traffic-btn traffic-max"
            title={win.isMaximized ? '원래 크기로' : '최대화'}
            onClick={(e) => {
              e.stopPropagation();
              toggleMaximize(win.id);
            }}
          >
            <Maximize2 size={7.5} strokeWidth={3} />
          </button>
        </div>

        <div className="window-title-center">
          <AppSquircleIcon appId={win.appId} size={18} />
          <span>{win.title}</span>
        </div>

        <div className="window-snap-actions">
          <button
            type="button"
            className="win-tool-btn"
            title="왼쪽 절반 분할"
            onClick={() => snapWindow(win.id, 'left')}
          >
            <PanelLeft size={13.5} />
          </button>
          <button
            type="button"
            className="win-tool-btn"
            title="오른쪽 절반 분할"
            onClick={() => snapWindow(win.id, 'right')}
          >
            <PanelRight size={13.5} />
          </button>
          <button
            type="button"
            className="win-tool-btn"
            title={win.isMaximized ? '창 복원' : '전체 화면 분할'}
            onClick={() => toggleMaximize(win.id)}
          >
            <Columns2 size={13.5} />
          </button>
        </div>
      </header>

      {/* Window App Content */}
      <div className="window-body">{children}</div>
    </section>
  );
}
