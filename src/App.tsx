import { useEffect, useRef, useState } from 'react';
import { CalculatorApp } from './apps/calculator/CalculatorApp';
import { CodePadApp } from './apps/editor/CodePadApp';
import { FilesApp } from './apps/files/FilesApp';
import { HangulApp } from './apps/hwp/HangulApp';
import { KanbanApp } from './apps/kanban/KanbanApp';
import { MediaApp } from './apps/media/MediaApp';
import { NotesApp } from './apps/notes/NotesApp';
import { SettingsApp } from './apps/settings/SettingsApp';
import { TerminalApp } from './apps/terminal/TerminalApp';
import { DataViewerApp } from './apps/viewer/DataViewerApp';
import { WhiteboardApp } from './apps/whiteboard/WhiteboardApp';
import { DesktopCanvas } from './components/desktop/DesktopCanvas';
import { DesktopWidgets } from './components/desktop/DesktopWidgets';
import { Dock } from './components/shell/Dock';
import { LockScreen } from './components/shell/LockScreen';
import { MobileShell } from './components/shell/MobileShell';
import { ContextMenuOverlay, ToastOverlay } from './components/shell/Overlays';
import { SpotlightModal } from './components/shell/SpotlightModal';
import { SystemModals } from './components/shell/SystemModals';
import { TopBar } from './components/shell/TopBar';
import { SnapPreviewOverlay } from './components/window/SnapPreviewOverlay';
import { WindowFrame } from './components/window/WindowFrame';
import { useDriveSyncStore } from './os/store/useDriveSyncStore';
import { useSystemStore } from './os/store/useSystemStore';
import { useVfsStore } from './os/store/useVfsStore';
import { useWindowStore } from './os/store/useWindowStore';
import type { WindowInstance } from './os/types';

function renderWindowContent(win: WindowInstance) {
  switch (win.appId) {
    case 'files':
      return <FilesApp win={win} />;
    case 'hwp':
      return <HangulApp win={win} />;
    case 'editor':
      return <CodePadApp win={win} />;
    case 'terminal':
      return <TerminalApp win={win} />;
    case 'kanban':
      return <KanbanApp />;
    case 'viewer':
      return <DataViewerApp win={win} />;
    case 'whiteboard':
      return <WhiteboardApp win={win} />;
    case 'media':
      return <MediaApp win={win} />;
    case 'notes':
      return <NotesApp />;
    case 'calculator':
      return <CalculatorApp />;
    case 'settings':
      return <SettingsApp win={win} />;
  }
}

export function App() {
  const theme = useSystemStore((s) => s.theme);
  const accent = useSystemStore((s) => s.accent);
  const wallpaper = useSystemStore((s) => s.wallpaper);
  const glassBlur = useSystemStore((s) => s.glassBlur);
  const shellMode = useSystemStore((s) => s.shellMode);

  const isReady = useVfsStore((s) => s.isReady);
  const initVfs = useVfsStore((s) => s.initVfs);

  const windows = useWindowStore((s) => s.windows);
  const openApp = useWindowStore((s) => s.openApp);
  const hasInitializedSession = useWindowStore((s) => s.hasInitializedSession);
  const markSessionInitialized = useWindowStore((s) => s.markSessionInitialized);

  const startSyncEngine = useDriveSyncStore((s) => s.startSyncEngine);

  const [viewportW, setViewportW] = useState(() =>
    typeof window !== 'undefined' ? window.innerWidth : 1280
  );
  const bootedRef = useRef(false);

  useEffect(() => {
    const onResize = () => setViewportW(window.innerWidth);
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, []);

  useEffect(() => {
    void initVfs();
  }, [initVfs]);

  const isMobileShell =
    shellMode === 'mobile' || (shellMode === 'auto' && viewportW < 768);

  // Only open the initial Welcome Guide on the very first boot when no prior window session exists
  useEffect(() => {
    if (isReady && !bootedRef.current) {
      bootedRef.current = true;
      if (!hasInitializedSession && windows.length === 0) {
        markSessionInitialized();
        if (!isMobileShell) {
          openApp('editor', { filePath: '/Desktop/시작 가이드.md' }, 'CodePad — 시작 가이드.md');
        }
      }
    }
  }, [hasInitializedSession, isMobileShell, isReady, markSessionInitialized, openApp, windows.length]);

  // Start Google Drive local-first auto-sync watcher once VFS is loaded
  useEffect(() => {
    if (!isReady) return;
    return startSyncEngine();
  }, [isReady, startSyncEngine]);

  return (
    <div
      className="os-root"
      data-theme={theme}
      data-accent={accent}
      data-blur={String(glassBlur)}
      style={{ backgroundImage: `url(${wallpaper})` }}
    >
      <h1 className="sr-only">AetherOS 개인용 웹 데스크톱 운영체제</h1>

      {isMobileShell ? (
        <MobileShell renderApp={renderWindowContent} />
      ) : (
        <>
          <TopBar />
          <DesktopCanvas />
          <DesktopWidgets />
          <SnapPreviewOverlay />

          {windows.map((win) => (
            <WindowFrame key={win.id} win={win}>
              {renderWindowContent(win)}
            </WindowFrame>
          ))}

          <Dock />
        </>
      )}

      <SpotlightModal />
      <SystemModals />
      <ContextMenuOverlay />
      <ToastOverlay />
      <LockScreen />
    </div>
  );
}

export default App;
