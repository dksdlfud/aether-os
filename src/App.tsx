import { useEffect, useRef } from 'react';
import { CalculatorApp } from './apps/calculator/CalculatorApp';
import { CodePadApp } from './apps/editor/CodePadApp';
import { FilesApp } from './apps/files/FilesApp';
import { MediaApp } from './apps/media/MediaApp';
import { NotesApp } from './apps/notes/NotesApp';
import { SettingsApp } from './apps/settings/SettingsApp';
import { TerminalApp } from './apps/terminal/TerminalApp';
import { DesktopCanvas } from './components/desktop/DesktopCanvas';
import { Dock } from './components/shell/Dock';
import { LockScreen } from './components/shell/LockScreen';
import { ContextMenuOverlay, ToastOverlay } from './components/shell/Overlays';
import { SpotlightModal } from './components/shell/SpotlightModal';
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
    case 'editor':
      return <CodePadApp win={win} />;
    case 'terminal':
      return <TerminalApp win={win} />;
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

  const isReady = useVfsStore((s) => s.isReady);
  const initVfs = useVfsStore((s) => s.initVfs);

  const windows = useWindowStore((s) => s.windows);
  const openApp = useWindowStore((s) => s.openApp);

  const startSyncEngine = useDriveSyncStore((s) => s.startSyncEngine);

  const bootedRef = useRef(false);

  useEffect(() => {
    void initVfs();
  }, [initVfs]);

  // Open the Welcome Guide cleanly on initial boot so the desktop feels immediately alive
  useEffect(() => {
    if (isReady && !bootedRef.current) {
      bootedRef.current = true;
      openApp('editor', { filePath: '/Desktop/시작 가이드.md' }, 'CodePad — 시작 가이드.md');
    }
  }, [isReady, openApp]);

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

      <TopBar />
      <DesktopCanvas />
      <SnapPreviewOverlay />

      {windows.map((win) => (
        <WindowFrame key={win.id} win={win}>
          {renderWindowContent(win)}
        </WindowFrame>
      ))}

      <Dock />
      <SpotlightModal />
      <ContextMenuOverlay />
      <ToastOverlay />
      <LockScreen />
    </div>
  );
}

export default App;
