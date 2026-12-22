import React, { useEffect, useMemo, useRef } from 'react';
import { motionScheduler, SPRING_PRESETS, Spring1D } from '../../os/motion/springEngine';
import { APP_DEFINITIONS, PINNED_TASKBAR_APPS } from '../../os/registry/apps';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { AppId } from '../../os/types';
import { AppSquircleIcon, DockFolderIcon, LaunchpadDockIcon, TrashDockIcon } from '../ui/OsIcons';

const BASE_ICON_SIZE = 46;
const MAX_SCALE = 1.48;
const MAGNIFY_RADIUS = 138;

interface DockItemPhysics {
  size: Spring1D;
  lift: Spring1D;
}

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

  const baseSize = dockSize === 'compact' ? 40 : dockSize === 'large' ? 54 : BASE_ICON_SIZE;
  const baseSizeRef = useRef(baseSize);
  baseSizeRef.current = baseSize;

  const itemRefs = useRef<Record<string, HTMLButtonElement | null>>({});
  const physicsRef = useRef<Record<string, DockItemPhysics>>({});
  const mouseXRef = useRef<number | null>(null);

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

  // Ensure every rendered Dock item has a Spring1D pair and subscribe to the shared motion scheduler
  useEffect(() => {
    const updateTargets = () => {
      const mx = mouseXRef.current;
      const bSize = baseSizeRef.current;
      for (const [key, el] of Object.entries(itemRefs.current)) {
        if (!el) continue;
        let phys = physicsRef.current[key];
        if (!phys) {
          phys = {
            size: new Spring1D(bSize, SPRING_PRESETS.dock),
            lift: new Spring1D(0, SPRING_PRESETS.dock),
          };
          physicsRef.current[key] = phys;
        }

        if (mx === null) {
          phys.size.setTarget(bSize);
          phys.lift.setTarget(0);
        } else {
          const rect = el.getBoundingClientRect();
          const center = rect.left + rect.width / 2;
          const dist = Math.abs(mx - center);
          if (dist >= MAGNIFY_RADIUS) {
            phys.size.setTarget(bSize);
            phys.lift.setTarget(0);
          } else {
            const factor = 0.5 * (1 + Math.cos((Math.PI * dist) / MAGNIFY_RADIUS));
            const scale = 1 + (MAX_SCALE - 1) * factor;
            phys.size.setTarget(bSize * scale);
            phys.lift.setTarget(factor * 12);
          }
        }
      }
    };

    // Update immediately when baseSize changes
    updateTargets();

    const unsub = motionScheduler.subscribe((dt) => {
      updateTargets();
      let anyMoving = false;
      for (const [key, el] of Object.entries(itemRefs.current)) {
        if (!el) continue;
        const phys = physicsRef.current[key];
        if (!phys) continue;

        const mSize = phys.size.step(dt);
        const mLift = phys.lift.step(dt);
        if (mSize || mLift) anyMoving = true;

        const curSize = phys.size.value;
        const curLift = phys.lift.value;
        el.style.width = `${curSize.toFixed(2)}px`;
        el.style.height = `${curSize.toFixed(2)}px`;
        el.style.transform = curLift > 0.05 ? `translate3d(0, ${(-curLift).toFixed(2)}px, 0)` : '';
        const svg = el.querySelector('svg');
        if (svg) {
          svg.style.width = `${curSize.toFixed(2)}px`;
          svg.style.height = `${curSize.toFixed(2)}px`;
        }
      }
      return anyMoving;
    });

    return unsub;
  }, [baseSize, dockApps]);

  // Apply physical spring bounce impulse when launching an app
  useEffect(() => {
    if (!bouncingAppId) return;
    const phys = physicsRef.current[`app-${bouncingAppId}`];
    if (phys) {
      phys.lift.impulse(280);
      motionScheduler.wake();
    }
  }, [bouncingAppId]);

  const handleDockMouseMove = (e: React.MouseEvent<HTMLElement>) => {
    mouseXRef.current = e.clientX;
    motionScheduler.wake();
  };

  const handleDockMouseLeave = () => {
    mouseXRef.current = null;
    motionScheduler.wake();
  };

  return (
    <div className="mac-dock-stage" onMouseDown={(e) => e.stopPropagation()}>
      <nav
        id="os-dock"
        className="mac-dock"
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
          const showLaunchpadAfter = idx === 0;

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
                style={{ width: baseSize, height: baseSize }}
                onClick={() => handleDockClick(appId)}
                aria-label={def.name}
              >
                <span className="mac-dock-tooltip">{def.shortName}</span>
                <AppSquircleIcon appId={appId} size={baseSize} />
                {isRunning && <span className="mac-dock-dot" />}
              </button>

              {showLaunchpadAfter && (
                <button
                  ref={(el) => {
                    itemRefs.current['sys-launchpad'] = el;
                  }}
                  type="button"
                  id="dock-btn-launchpad"
                  className="mac-dock-item"
                  style={{ width: baseSize, height: baseSize }}
                  onClick={() => setStartMenuOpen(!startMenuOpen)}
                  aria-label="Launchpad (모든 앱)"
                >
                  <span className="mac-dock-tooltip">Launchpad</span>
                  <LaunchpadDockIcon size={baseSize} />
                </button>
              )}
            </React.Fragment>
          );
        })}

        <div className="mac-dock-divider" />

        {/* Documents Folder Stack */}
        <button
          ref={(el) => {
            itemRefs.current['sys-docs'] = el;
          }}
          type="button"
          id="dock-btn-documents"
          className="mac-dock-item"
          style={{ width: baseSize, height: baseSize }}
          onClick={() => openApp('files', { initialDir: '/Documents' }, '문서')}
          aria-label="문서 폴더"
        >
          <span className="mac-dock-tooltip">문서</span>
          <DockFolderIcon size={baseSize} />
        </button>

        {/* Trash Bin */}
        <button
          ref={(el) => {
            itemRefs.current['sys-trash'] = el;
          }}
          type="button"
          id="dock-btn-trash"
          className="mac-dock-item"
          style={{ width: baseSize, height: baseSize }}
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
          <TrashDockIcon isEmpty={trashItems.length === 0} size={baseSize} />
        </button>
      </nav>
    </div>
  );
}
