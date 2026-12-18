import { APP_DEFINITIONS, DOCK_APPS } from '../../os/registry/apps';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import { AppSquircleIcon, TrashDockIcon } from '../ui/OsIcons';

export function Dock() {
  const dockSize = useSystemStore((s) => s.dockSize);
  const openContextMenu = useSystemStore((s) => s.openContextMenu);
  const closeAllPopovers = useSystemStore((s) => s.closeAllPopovers);

  const windows = useWindowStore((s) => s.windows);
  const activeWindowId = useWindowStore((s) => s.activeWindowId);
  const handleDockClick = useWindowStore((s) => s.handleDockClick);
  const openApp = useWindowStore((s) => s.openApp);

  const nodes = useVfsStore((s) => s.nodes);
  const listChildren = useVfsStore((s) => s.listChildren);
  const emptyTrash = useVfsStore((s) => s.emptyTrash);
  void nodes;

  const trashItems = listChildren('/Trash');
  const iconPx = dockSize === 'compact' ? 38 : dockSize === 'large' ? 52 : 45;

  return (
    <nav className="os-dock-wrapper" aria-label="애플리케이션 독">
      <div className="os-dock">
        {DOCK_APPS.map((appId) => {
          const def = APP_DEFINITIONS[appId];
          const appWindows = windows.filter((w) => w.appId === appId);
          const isRunning = appWindows.length > 0;
          const isActive = appWindows.some((w) => w.id === activeWindowId && !w.isMinimized);

          return (
            <button
              key={appId}
              type="button"
              id={`dock-app-${appId}`}
              className="dock-item"
              onClick={() => {
                closeAllPopovers();
                handleDockClick(appId);
              }}
              onContextMenu={(e) => {
                e.preventDefault();
                openContextMenu(e.clientX, e.clientY - 110, [
                  {
                    id: 'launch',
                    label: def.singleton && isRunning ? `${def.name} 창 열기` : `새 ${def.name} 창`,
                    onClick: () => openApp(appId),
                  },
                ]);
              }}
            >
              <span className="dock-tooltip">{def.name}</span>
              <AppSquircleIcon appId={appId} size={iconPx} />
              {isRunning && (
                <span className={`dock-running-dot ${isActive ? 'is-active' : ''}`} />
              )}
            </button>
          );
        })}

        <div className="dock-divider" />

        <button
          type="button"
          id="dock-trash"
          className="dock-item"
          onClick={() => {
            closeAllPopovers();
            openApp('files', { initialDir: '/Trash' }, '파일 탐색기 — 휴지통');
          }}
          onContextMenu={(e) => {
            e.preventDefault();
            openContextMenu(e.clientX, e.clientY - 100, [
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
          <span className="dock-tooltip">
            휴지통 {trashItems.length > 0 ? `(${trashItems.length})` : ''}
          </span>
          <TrashDockIcon isEmpty={trashItems.length === 0} size={iconPx} />
        </button>
      </div>
    </nav>
  );
}
