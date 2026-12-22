import React, { useMemo, useRef, useState } from 'react';
import { APP_DEFINITIONS, PINNED_TASKBAR_APPS } from '../../os/registry/apps';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { AppId } from '../../os/types';
import { AppSquircleIcon, DockFolderIcon, LaunchpadDockIcon, TrashDockIcon } from '../ui/OsIcons';

const BASE_ICON_SIZE = 46;
const MAX_SCALE = 1.48;
const MAGNIFY_RADIUS = 136;

export function MacDock() {
  const dockSize = useSystemStore((s) => s.dockSize);
  const startMenuOpen = useSystemStore((s) => s.startMenuOpen);
  const setStartMenuOpen = useSystemStore((s) => s.setStartMenuOpen);
  const openContextMenu = useSystemStore((s) => s.openContextMenu);

  const windows = useWindowStore((s) => s.windows);
  const bouncingAppId = useWindowStore((s) => s.bouncingAppId);
  const handleDockClick = useWindowStore((s) => s.handleDockClick);
  const openApp = useWindowStore((s) => s.openApp);

  const nodes = useVfsStore((s) => s.nodes);
  const listChildren = useVfsStore((s) => s.listChildren);
  const emptyTrash = useVfsStore((s) => s.emptyTrash);
  void nodes;

  const [mouseX, setMouseX] = useState<number | null>(null);
  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});

  const baseSize = dockSize === 'compact' ? 40 : dockSize === 'large' ? 54 : BASE_ICON_SIZE;

  // Pinned apps + any currently running unpinned apps
  const dockApps = useMemo<AppId[]>(() => {
    const list: AppId[] = [...PINNED_TASKBAR_APPS];
    for (const w of windows) {
      if (!list.includes(w.appId)) {
        list.push(w.appId);
      }
    }
    return list;
  }, [windows]);

  const trashItems = listChildren('/Trash');

  const getMagnifiedMetrics = (key: string) => {
    if (mouseX === null) {
      return { size: baseSize, lift: 0 };
    }
    const el = itemRefs.current[key];
    if (!el) return { size: baseSize, lift: 0 };
    const rect = el.getBoundingClientRect();
    const center = rect.left + rect.width / 2;
    const dist = Math.abs(mouseX - center);
    if (dist >= MAGNIFY_RADIUS) {
      return { size: baseSize, lift: 0 };
    }
    // Smooth cosine bell magnification curve like macOS Dock
    const factor = 0.5 * (1 + Math.cos((Math.PI * dist) / MAGNIFY_RADIUS));
    const scale = 1 + (MAX_SCALE - 1) * factor;
    return {
      size: Math.round(baseSize * scale),
      lift: Math.round(factor * 12),
    };
  };

  const handleDockMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    setMouseX(e.clientX);
  };

  const handleDockMouseLeave = () => {
    setMouseX(null);
  };

  return (
    <div className="mac-dock-stage" onMouseDown={(e) => e.stopPropagation()}>
      <nav
        id="os-dock"
        className="mac-dock lg-reactive"
        aria-label="macOS Dock"
        onMouseMove={handleDockMouseMove}
        onMouseLeave={handleDockMouseLeave}
      >
        {/* Finder + Launchpad + Pinned/Running Apps */}
        {dockApps.map((appId, idx) => {
          const def = APP_DEFINITIONS[appId];
          const appWins = windows.filter((w) => w.appId === appId);
          const isRunning = appWins.length > 0;
          const isBouncing = bouncingAppId === appId;

          const appKey = `app-${appId}`;
          const { size, lift } = getMagnifiedMetrics(appKey);

          // Place Launchpad right after Finder (index 0) exactly like macOS!
          const showLaunchpadAfter = idx === 0;
          const lpMetrics = showLaunchpadAfter ? getMagnifiedMetrics('sys-launchpad') : null;

          return (
            <React.Fragment key={appId}>
              <button
                ref={(el) => {
                  itemRefs.current[appKey] = el;
                }}
                type="button"
                id={`dock-btn-${appId}`}
                data-dock-app={appId}
                className={`mac-dock-item ${isBouncing ? 'is-bouncing' : ''}`}
                style={{
                  width: size,
                  height: size,
                  transform: lift > 0 ? `translateY(-${lift}px)` : undefined,
                }}
                onClick={() => handleDockClick(appId)}
                aria-label={def.name}
              >
                <span className="mac-dock-tooltip">{def.shortName}</span>
                <AppSquircleIcon appId={appId} size={size} />
                {isRunning && <span className="mac-dock-dot" />}
              </button>

              {showLaunchpadAfter && lpMetrics && (
                <button
                  ref={(el) => {
                    itemRefs.current['sys-launchpad'] = el;
                  }}
                  type="button"
                  id="dock-btn-launchpad"
                  className="mac-dock-item"
                  style={{
                    width: lpMetrics.size,
                    height: lpMetrics.size,
                    transform: lpMetrics.lift > 0 ? `translateY(-${lpMetrics.lift}px)` : undefined,
                  }}
                  onClick={() => setStartMenuOpen(!startMenuOpen)}
                  aria-label="Launchpad (모든 앱)"
                >
                  <span className="mac-dock-tooltip">Launchpad</span>
                  <LaunchpadDockIcon size={lpMetrics.size} />
                </button>
              )}
            </React.Fragment>
          );
        })}

        <div className="mac-dock-divider" />

        {/* Documents Folder Stack */}
        {(() => {
          const m = getMagnifiedMetrics('sys-docs');
          return (
            <button
              ref={(el) => {
                itemRefs.current['sys-docs'] = el;
              }}
              type="button"
              id="dock-btn-documents"
              className="mac-dock-item"
              style={{
                width: m.size,
                height: m.size,
                transform: m.lift > 0 ? `translateY(-${m.lift}px)` : undefined,
              }}
              onClick={() => openApp('files', { initialDir: '/Documents' }, '문서')}
              aria-label="문서 폴더"
            >
              <span className="mac-dock-tooltip">문서</span>
              <DockFolderIcon size={m.size} />
            </button>
          );
        })()}

        {/* Trash Bin */}
        {(() => {
          const m = getMagnifiedMetrics('sys-trash');
          return (
            <button
              ref={(el) => {
                itemRefs.current['sys-trash'] = el;
              }}
              type="button"
              id="dock-btn-trash"
              className="mac-dock-item"
              style={{
                width: m.size,
                height: m.size,
                transform: m.lift > 0 ? `translateY(-${m.lift}px)` : undefined,
              }}
              onClick={() => openApp('files', { initialDir: '/Trash' }, '휴지통')}
              onContextMenu={(e) => {
                e.preventDefault();
                openContextMenu(e.clientX, e.clientY, [
                  {
                    id: 'open-trash',
                    label: '휴지통 열기',
                    onClick: () => openApp('files', { initialDir: '/Trash' }, '휴지통'),
                  },
                  {
                    id: 'empty-trash',
                    label: '휴지통 비우기',
                    danger: true,
                    disabled: trashItems.length === 0,
                    onClick: () => void emptyTrash(),
                  },
                ]);
              }}
              aria-label="휴지통"
            >
              <span className="mac-dock-tooltip">
                휴지통 {trashItems.length > 0 ? `(${trashItems.length})` : ''}
              </span>
              <TrashDockIcon isEmpty={trashItems.length === 0} size={m.size} />
            </button>
          );
        })()}
      </nav>
    </div>
  );
}
