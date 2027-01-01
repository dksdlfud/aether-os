import { AlertCircle, Loader2 } from 'lucide-react';
import { Component, type ErrorInfo, lazy, type ReactNode, Suspense, useEffect, useRef, useState } from 'react';
import { DesktopCanvas } from './components/desktop/DesktopCanvas';
import { DesktopWidgets } from './components/desktop/DesktopWidgets';
import { ClipboardHistoryModal } from './components/shell/ClipboardHistoryModal';
import { LaunchpadOverlay } from './components/shell/LaunchpadOverlay';
import { LockScreen } from './components/shell/LockScreen';
import { MacDock } from './components/shell/MacDock';
import { MacMenuBar } from './components/shell/MacMenuBar';
import { MissionControlOverlay } from './components/shell/MissionControlOverlay';
import { MobileShell } from './components/shell/MobileShell';
import { ContextMenuOverlay, ToastOverlay } from './components/shell/Overlays';
import { SpotlightModal } from './components/shell/SpotlightModal';
import { StageManagerStrip } from './components/shell/StageManagerStrip';
import { SystemModals } from './components/shell/SystemModals';
import { GenieOverlay } from './components/window/GenieOverlay';
import { SnapPreviewOverlay } from './components/window/SnapPreviewOverlay';
import { WindowFrame } from './components/window/WindowFrame';
import { applyOsFonts, syncVfsFontsToDocument } from './os/fonts/fontManager';
import { useDriveSyncStore } from './os/store/useDriveSyncStore';
import { useSystemStore } from './os/store/useSystemStore';
import { useVfsStore } from './os/store/useVfsStore';
import { useWindowStore } from './os/store/useWindowStore';
import type { WindowInstance } from './os/types';

const QuickLookModal = lazy(() =>
  import('./components/shell/QuickLookModal').then((m) => ({ default: m.QuickLookModal }))
);
const ScreenCaptureModal = lazy(() =>
  import('./components/shell/ScreenCaptureModal').then((m) => ({ default: m.ScreenCaptureModal }))
);

let clipboardWriteWrapped = false;

// Lazy-load all built-in apps so initial desktop boot stays fast and lightweight
const FilesApp = lazy(() => import('./apps/files/FilesApp').then((m) => ({ default: m.FilesApp })));
const HangulApp = lazy(() => import('./apps/hwp/HangulApp').then((m) => ({ default: m.HangulApp })));
const CodePadApp = lazy(() => import('./apps/editor/CodePadApp').then((m) => ({ default: m.CodePadApp })));
const TerminalApp = lazy(() => import('./apps/terminal/TerminalApp').then((m) => ({ default: m.TerminalApp })));
const KanbanApp = lazy(() => import('./apps/kanban/KanbanApp').then((m) => ({ default: m.KanbanApp })));
const DataViewerApp = lazy(() => import('./apps/viewer/DataViewerApp').then((m) => ({ default: m.DataViewerApp })));
const WhiteboardApp = lazy(() => import('./apps/whiteboard/WhiteboardApp').then((m) => ({ default: m.WhiteboardApp })));
const MediaApp = lazy(() => import('./apps/media/MediaApp').then((m) => ({ default: m.MediaApp })));
const NotesApp = lazy(() => import('./apps/notes/NotesApp').then((m) => ({ default: m.NotesApp })));
const SettingsApp = lazy(() => import('./apps/settings/SettingsApp').then((m) => ({ default: m.SettingsApp })));
const CalculatorApp = lazy(() => import('./apps/calculator/CalculatorApp'));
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
const PythonApp = lazy(() => import('./apps/python/PythonApp'));
const ModelViewerApp = lazy(() => import('./apps/viewer3d/ModelViewerApp'));
const QrStudioApp = lazy(() => import('./apps/qrstudio/QrStudioApp'));
const CyberChefApp = lazy(() => import('./apps/cyberchef/CyberChefApp'));

class AppWindowBoundary extends Component<
  { label: string; children: ReactNode },
  { hasError: boolean; message: string; retryKey: number }
> {
  state = { hasError: false, message: '', retryKey: 0 };

  static getDerivedStateFromError(error: Error) {
    return { hasError: true, message: error.message || '앱 엔진을 불러오지 못했습니다.' };
  }

  componentDidCatch(_error: Error, _info: ErrorInfo) {
    // Error is isolated inside the window without crashing the OS shell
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
    return (
      <Suspense key={this.state.retryKey} fallback={<AppLoadingFallback label={this.props.label} />}>
        {this.props.children}
      </Suspense>
    );
  }
}

function AppLoadingFallback({ label }: { label: string }) {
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
      <Loader2 size={20} className="spin" />
      <span>{label} 불러오는 중...</span>
    </div>
  );
}

function renderWindowContent(win: WindowInstance) {
  switch (win.appId) {
    case 'files':
      return (
        <AppWindowBoundary label="Finder">
          <FilesApp win={win} />
        </AppWindowBoundary>
      );
    case 'hwp':
      return (
        <AppWindowBoundary label="한글 (rhwp)">
          <HangulApp win={win} />
        </AppWindowBoundary>
      );
    case 'word':
      return (
        <AppWindowBoundary label="워드 (DOCX)">
          <WordApp win={win} />
        </AppWindowBoundary>
      );
    case 'excel':
      return (
        <AppWindowBoundary label="엑셀 (XLSX)">
          <ExcelApp win={win} />
        </AppWindowBoundary>
      );
    case 'powerpoint':
      return (
        <AppWindowBoundary label="파워포인트 (PPTX)">
          <PowerPointApp win={win} />
        </AppWindowBoundary>
      );
    case 'excalidraw':
      return (
        <AppWindowBoundary label="Excalidraw">
          <ExcalidrawApp win={win} />
        </AppWindowBoundary>
      );
    case 'photostudio':
      return (
        <AppWindowBoundary label="포토 스튜디오">
          <PhotoStudioApp />
        </AppWindowBoundary>
      );
    case 'blocknote':
      return (
        <AppWindowBoundary label="BlockNote">
          <BlockNoteApp win={win} />
        </AppWindowBoundary>
      );
    case 'calendar':
      return (
        <AppWindowBoundary label="캘린더">
          <CalendarApp />
        </AppWindowBoundary>
      );
    case 'converter':
      return (
        <AppWindowBoundary label="미디어 변환기">
          <MediaConverterApp />
        </AppWindowBoundary>
      );
    case 'ruffle':
      return (
        <AppWindowBoundary label="Ruffle 플래시">
          <RuffleApp win={win} />
        </AppWindowBoundary>
      );
    case 'sqlite':
      return (
        <AppWindowBoundary label="SQLite Studio">
          <SqliteStudioApp win={win} />
        </AppWindowBoundary>
      );
    case 'python':
      return (
        <AppWindowBoundary label="Python 노트북">
          <PythonApp win={win} />
        </AppWindowBoundary>
      );
    case 'viewer3d':
      return (
        <AppWindowBoundary label="3D 모델 뷰어">
          <ModelViewerApp win={win} />
        </AppWindowBoundary>
      );
    case 'qrstudio':
      return (
        <AppWindowBoundary label="QR 스튜디오">
          <QrStudioApp />
        </AppWindowBoundary>
      );
    case 'cyberchef':
      return (
        <AppWindowBoundary label="CyberChef">
          <CyberChefApp />
        </AppWindowBoundary>
      );
    case 'editor':
      return (
        <AppWindowBoundary label="CodePad">
          <CodePadApp win={win} />
        </AppWindowBoundary>
      );
    case 'terminal':
      return (
        <AppWindowBoundary label="터미널">
          <TerminalApp win={win} />
        </AppWindowBoundary>
      );
    case 'kanban':
      return (
        <AppWindowBoundary label="칸반 보드">
          <KanbanApp />
        </AppWindowBoundary>
      );
    case 'viewer':
      return (
        <AppWindowBoundary label="데이터 & PDF 뷰어">
          <DataViewerApp win={win} />
        </AppWindowBoundary>
      );
    case 'whiteboard':
      return (
        <AppWindowBoundary label="화이트보드">
          <WhiteboardApp win={win} />
        </AppWindowBoundary>
      );
    case 'media':
      return (
        <AppWindowBoundary label="미디어 스튜디오">
          <MediaApp win={win} />
        </AppWindowBoundary>
      );
    case 'notes':
      return (
        <AppWindowBoundary label="노트 & 할 일">
          <NotesApp />
        </AppWindowBoundary>
      );
    case 'calculator':
      return (
        <AppWindowBoundary label="공학용 계산기">
          <CalculatorApp />
        </AppWindowBoundary>
      );
    case 'settings':
      return (
        <AppWindowBoundary label="시스템 설정">
          <SettingsApp win={win} />
        </AppWindowBoundary>
      );
  }
}

export function App() {
  const theme = useSystemStore((s) => s.theme);
  const accent = useSystemStore((s) => s.accent);
  const wallpaper = useSystemStore((s) => s.wallpaper);
  const glassBlur = useSystemStore((s) => s.glassBlur);
  const shellMode = useSystemStore((s) => s.shellMode);
  const systemFont = useSystemStore((s) => s.systemFont);
  const monoFont = useSystemStore((s) => s.monoFont);
  const quickLookPath = useSystemStore((s) => s.quickLookPath);
  const screenCaptureOpen = useSystemStore((s) => s.screenCaptureOpen);

  const isReady = useVfsStore((s) => s.isReady);
  const fontsVersion = useVfsStore((s) => s.fontsVersion);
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

  // Automatically record text copied anywhere inside AetherOS into Clipboard History
  useEffect(() => {
    const onCopy = () => {
      const activeEl = document.activeElement as
        | HTMLInputElement
        | HTMLTextAreaElement
        | null;
      if (activeEl && activeEl.tagName === 'INPUT' && activeEl.type === 'password') {
        return;
      }
      let text = '';
      if (
        activeEl &&
        (activeEl.tagName === 'INPUT' || activeEl.tagName === 'TEXTAREA') &&
        typeof activeEl.selectionStart === 'number' &&
        typeof activeEl.selectionEnd === 'number' &&
        activeEl.selectionEnd > activeEl.selectionStart
      ) {
        text = activeEl.value.slice(activeEl.selectionStart, activeEl.selectionEnd);
      } else {
        text = window.getSelection()?.toString() ?? '';
      }
      if (text.trim()) {
        useSystemStore.getState().recordClipboardText(text, '복사됨');
      }
    };

    document.addEventListener('copy', onCopy);

    if (!clipboardWriteWrapped && navigator.clipboard && typeof navigator.clipboard.writeText === 'function') {
      clipboardWriteWrapped = true;
      const originalWriteText = navigator.clipboard.writeText.bind(navigator.clipboard);
      try {
        navigator.clipboard.writeText = async (data: string) => {
          if (typeof data === 'string' && data.trim()) {
            useSystemStore.getState().recordClipboardText(data, '앱 복사');
          }
          return originalWriteText(data);
        };
      } catch {
        // Ignore if browser makes navigator.clipboard.writeText non-writable
      }
    }

    return () => {
      document.removeEventListener('copy', onCopy);
    };
  }, []);

  useEffect(() => {
    void initVfs();
  }, [initVfs]);

  // Register custom user fonts from VFS /Fonts into document.fonts only when /Fonts changes
  useEffect(() => {
    if (!isReady) return;
    void syncVfsFontsToDocument(useVfsStore.getState().nodes);
  }, [isReady, fontsVersion]);

  // Apply chosen custom UI & monospace fonts live across the entire OS
  useEffect(() => {
    applyOsFonts(systemFont, monoFont);
  }, [systemFont, monoFont]);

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
      style={{ backgroundImage: `url(${wallpaper})` }}
    >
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
          <StageManagerStrip />
          <MacDock />
          <LaunchpadOverlay />
          <MissionControlOverlay />
        </>
      )}

      <SpotlightModal />
      <ClipboardHistoryModal />
      {quickLookPath && (
        <Suspense fallback={null}>
          <QuickLookModal />
        </Suspense>
      )}
      {screenCaptureOpen && (
        <Suspense fallback={null}>
          <ScreenCaptureModal />
        </Suspense>
      )}
      <SystemModals />
      <ContextMenuOverlay />
      <ToastOverlay />
      <LockScreen />
    </div>
  );
}

export default App;
