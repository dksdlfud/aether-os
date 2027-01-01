import { X } from 'lucide-react';
import { APP_DEFINITIONS } from '../../os/registry/apps';
import { useWindowStore } from '../../os/store/useWindowStore';
import { AppSquircleIcon } from '../ui/OsIcons';

export function StageManagerStrip() {
  const stageManagerEnabled = useWindowStore((s) => s.stageManagerEnabled);
  const missionControlOpen = useWindowStore((s) => s.missionControlOpen);
  const spaces = useWindowStore((s) => s.spaces);
  const activeSpaceId = useWindowStore((s) => s.activeSpaceId);
  const windows = useWindowStore((s) => s.windows);
  const activeWindowId = useWindowStore((s) => s.activeWindowId);
  const spaceTransitionHint = useWindowStore((s) => s.spaceTransitionHint);
  const focusWindow = useWindowStore((s) => s.focusWindow);
  const closeWindow = useWindowStore((s) => s.closeWindow);

  const fallbackSpaceId = spaces[0]?.id ?? 'space-1';

  const stagedWindows =
    stageManagerEnabled && !missionControlOpen
      ? windows
          .filter(
            (w) =>
              !w.isMinimized &&
              (w.spaceId || fallbackSpaceId) === activeSpaceId &&
              w.id !== activeWindowId
          )
          .sort((a, b) => b.zIndex - a.zIndex)
          .slice(0, 6)
      : [];

  return (
    <>
      {/* Space Switch Floating macOS Sonoma HUD Pill */}
      {spaceTransitionHint && !missionControlOpen && (
        <div key={spaceTransitionHint.seq} className="mac-space-hud-pill" role="status">
          <span className="mac-space-hud-num">{spaceTransitionHint.index}</span>
          <span>{spaceTransitionHint.name}</span>
        </div>
      )}

      {/* Left-edge macOS Sonoma Stage Manager Strip */}
      {stagedWindows.length > 0 && (
        <aside className="mac-stage-strip" aria-label="Stage Manager 최근 창">
          {stagedWindows.map((win) => {
            const def = APP_DEFINITIONS[win.appId];
            return (
              <div
                key={win.id}
                className="mac-stage-card"
                onClick={() => focusWindow(win.id)}
                title={`${win.title} — 클릭해 스테이지로 가져오기`}
              >
                <button
                  type="button"
                  className="mac-stage-close"
                  aria-label={`${win.title} 닫기`}
                  onClick={(e) => {
                    e.stopPropagation();
                    closeWindow(win.id);
                  }}
                >
                  <X size={10} />
                </button>
                <AppSquircleIcon appId={win.appId} size={34} />
                <span className="mac-stage-title">{win.title}</span>
                <span className="mac-stage-sub">{def?.shortName ?? win.appId}</span>
              </div>
            );
          })}
        </aside>
      )}
    </>
  );
}
