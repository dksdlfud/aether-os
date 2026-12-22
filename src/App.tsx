import { AlertCircle, Loader2 } from 'lucide-react';
import { Component, type ErrorInfo, lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react';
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
import { LaunchpadOverlay } from './components/shell/LaunchpadOverlay';
import { LiquidGlassEngine } from './components/shell/LiquidGlassEngine';
import { LockScreen } from './components/shell/LockScreen';
import { MacDock } from './components/shell/MacDock';
import { MacMenuBar } from './components/shell/MacMenuBar';
import { MobileShell } from './components/shell/MobileShell';
import { ContextMenuOverlay, ToastOverlay } from './components/shell/Overlays';
import { SpotlightModal } from './components/shell/SpotlightModal';
import { SystemModals } from './components/shell/SystemModals';
import { GenieOverlay } from './components/window/GenieOverlay';
import { SnapPreviewOverlay } from './components/window/SnapPreviewOverlay';
import { WindowFrame } from './components/window/WindowFrame';
import { useDriveSyncStore } from './os/store/useDriveSyncStore';
import { useSystemStore } from './os/store/useSystemStore';
import { useVfsStore } from './os/store/useVfsStore';
import { useWindowStore } from './os/store/useWindowStore';
import type { WindowInstance } from './os/types';

const WordApp = lazy(() => import('./apps/office/WordApp'));
const ExcelApp = lazy(() => import('./apps/office/ExcelApp'));
const PowerPointApp = lazy(() => import('./apps/office/PowerPointApp'));
const ExcalidrawApp = lazy(() => import('./apps/excalidraw/ExcalidrawApp'));
const PhotoStudioApp = lazy(() => import('./apps/photostudio/PhotoStudioApp'));
const BlockNoteApp = lazy(() => import('./apps/blocknote/BlockNoteApp'));
const CalendarApp = lazy(() => import('./apps/calendar/CalendarApp'));
const MediaConverterApp = lazy(() => import('./apps/ffmpeg/MediaConverterApp'));
const RuffleApp = lazy(() => import('./apps/ruffle/RuffleApp'));
const SqliteStudioApp = lazy(() => import('./apps/sqlite/SqliteStudioApp'));
const CyberChefApp = lazy(() => import('./apps/cyberchef/CyberChefApp'));

class OfficeErrorBoundary extends Component<
  { label: string; children: ReactNode },
  { hasError: boolean; message: string; retryKey: number }
> {
  state = { hasError: false, message: '', retryKey: 0 };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || '엔진을 불러오지 못했습니다.' };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is displayed inside the app window without crashing the OS shell
  }

  render() {
    if (this.state.hasError) {
      return (
        <div
          style={{
            width: '100%',
            height: '100%',
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            gap: 10,
            padding: 24,
            background: 'var(--surface-window)',
            color: 'var(--text-primary)',
            textAlign: 'center',
          }}
        >
          <AlertCircle size={26} color="#f59e0b" />
          <div style={{ fontSize: 14, fontWeight: 600 }}>{this.props.label} 로드 실패</div>
          <div style={{ fontSize: 12, color: 'var(--text-secondary)', maxWidth: 420 }}>
            {this.state.message}
          </div>
          <button
            type="button"
            className="os-btn os-btn-primary"
            onClick={() =>
              this.setState((prev) => ({ hasError: false, message: '', retryKey: prev.retryKey + 1 }))
            }
          >
            다시 시도
          </button>
        </div>
      );
    }
    return <Suspense key={this.state.retryKey} fallback={<OfficeLoadingFallback label={this.props.label} />}>{this.props.children}</Suspense>;
  }
}

function OfficeLoadingFallback({ label }: { label: string }) {
  return (
    <div
      style={{
        width: '100%',
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'center',
        gap: 10,
        background: 'var(--surface-window)',
        color: 'var(--text-secondary)',
        fontSize: 13,
      }}
    >
      <Loader2 size={22} className="spin" />
      <span>{label} 엔진을 불러오는 중...</span>
    </div>
  );
}

function renderWindowContent(win: WindowInstance) {
  switch (win.appId) {
    case 'files':
      return <FilesApp win={win} />;
    case 'hwp':
      return <HangulApp win={win} />;
    case 'word':
      return (
        <OfficeErrorBoundary label="워드 (DOCX)">
          <WordApp win={win} />
        </OfficeErrorBoundary>
      );
    case 'excel':
      return (
        <OfficeErrorBoundary label="엑셀 (XLSX)">
          <ExcelApp win={win} />
        </OfficeErrorBoundary>
      );
    case 'powerpoint':
      return (
        <OfficeErrorBoundary label="파워포인트 (PPTX)">
          <PowerPointApp win={win} />
        </OfficeErrorBoundary>
      );
    case 'excalidraw':
      return (
        <OfficeErrorBoundary label="Excalidraw">
          <ExcalidrawApp win={win} />
        </OfficeErrorBoundary>
      );
    case 'photostudio':
      return (
        <OfficeErrorBoundary label="포토 스튜디오">
          <PhotoStudioApp />
        </OfficeErrorBoundary>
      );
    case 'blocknote':
      return (
        <OfficeErrorBoundary label="BlockNote">
          <BlockNoteApp win={win} />
        </OfficeErrorBoundary>
      );
    case 'calendar':
      return (
        <OfficeErrorBoundary label="캘린더">
          <CalendarApp />
        </OfficeErrorBoundary>
      );
    case 'converter':
      return (
        <OfficeErrorBoundary label="미디어 변환기">
          <MediaConverterApp />
        </OfficeErrorBoundary>
      );
    case 'ruffle':
      return (
        <OfficeErrorBoundary label="Ruffle 플래시">
          <RuffleApp win={win} />
        </OfficeErrorBoundary>
      );
    case 'sqlite':
      return (
        <OfficeErrorBoundary label="SQLite Studio">
          <SqliteStudioApp win={win} />
        </OfficeErrorBoundary>
      );
    case 'cyberchef':
      return (
        <OfficeErrorBoundary label="CyberChef">
          <CyberChefApp />
        </OfficeErrorBoundary>
      );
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
  const clearGlassIcons = useSystemStore((s) => s.clearGlassIcons);
  const shellMode = useSystemStore((s) => s.shellMode);

  const isReady = useVfsStore((s) => s.isReady);
  const initVfs = useVfsStore((s) => s.initVfs);

  const windows = useWindowStore((s) => s.windows);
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

  useEffect(() => {
    if (isReady && !bootedRef.current) {
      bootedRef.current = true;
      if (!hasInitializedSession) {
        markSessionInitialized();
      }
    }
  }, [hasInitializedSession, isReady, markSessionInitialized]);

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
      data-clear-icons={String(clearGlassIcons)}
      style={{ backgroundImage: `url(${wallpaper})` }}
    >
      <LiquidGlassEngine />
      <h1 className="sr-only">AetherOS 개인용 웹 데스크톱 운영체제</h1>

      {isMobileShell ? (
        <MobileShell renderApp={renderWindowContent} />
      ) : (
        <>
          <MacMenuBar />
          <DesktopCanvas />
          <DesktopWidgets />
          <SnapPreviewOverlay />

          {windows.map((win) => (
            <WindowFrame key={win.id} win={win}>
              {renderWindowContent(win)}
            </WindowFrame>
          ))}

          <GenieOverlay />
          <MacDock />
          <LaunchpadOverlay />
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
