import {
  createEditor,
  createStudio,
  type RhwpEditor,
} from '@rhwp/editor';
import {
  AlertCircle,
  CheckCircle2,
  Download,
  ExternalLink,
  FilePlus2,
  FileText,
  FolderOpen,
  FormInput,
  Plus,
  RefreshCw,
  Save,
  SaveAll,
  Settings2,
  Upload,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { WindowInstance } from '../../os/types';
import {
  formatBytes,
  getBaseName,
  getExtension,
  guessMimeType,
  isEncryptedNode,
  isHwpNode,
  joinPath,
} from '../../os/vfs/pathUtils';

const DEFAULT_STUDIO_URL = 'https://edwardkim.github.io/rhwp/';
const STUDIO_PREFS_KEY = 'aether-os-rhwp-prefs-v1';

type SaveFormat = 'hwpx' | 'hwp' | 'hml';
type RendererMode = 'canvas2d' | 'auto' | 'canvaskit';

interface StudioPrefs {
  studioUrl: string;
  renderer: RendererMode;
}

function loadStudioPrefs(): StudioPrefs {
  try {
    const raw = localStorage.getItem(STUDIO_PREFS_KEY);
    if (!raw) return { studioUrl: DEFAULT_STUDIO_URL, renderer: 'canvas2d' };
    const parsed = JSON.parse(raw) as Partial<StudioPrefs>;
    return {
      studioUrl: parsed.studioUrl?.trim() || DEFAULT_STUDIO_URL,
      renderer:
        parsed.renderer === 'auto' || parsed.renderer === 'canvaskit'
          ? parsed.renderer
          : 'canvas2d',
    };
  } catch {
    return { studioUrl: DEFAULT_STUDIO_URL, renderer: 'canvas2d' };
  }
}

function uint8ToDataUrl(bytes: Uint8Array, mimeType: string): string {
  let binary = '';
  const chunk = 8192;
  for (let i = 0; i < bytes.length; i += chunk) {
    binary += String.fromCharCode(...bytes.subarray(i, i + chunk));
  }
  return `data:${mimeType};base64,${btoa(binary)}`;
}

async function nodeContentToUint8(content: string): Promise<Uint8Array> {
  if (content.startsWith('data:')) {
    const commaIdx = content.indexOf(',');
    const meta = content.slice(0, commaIdx);
    const body = content.slice(commaIdx + 1);
    if (meta.includes(';base64')) {
      const bin = atob(body);
      const out = new Uint8Array(bin.length);
      for (let i = 0; i < bin.length; i++) {
        out[i] = bin.charCodeAt(i);
      }
      return out;
    }
    return new TextEncoder().encode(decodeURIComponent(body));
  }
  return new TextEncoder().encode(content);
}

function inferFormat(fileName: string): SaveFormat {
  const ext = getExtension(fileName);
  if (ext === 'hwp') return 'hwp';
  if (ext === 'hml') return 'hml';
  return 'hwpx';
}

function mimeForFormat(fmt: SaveFormat): string {
  if (fmt === 'hwp') return 'application/x-hwp';
  if (fmt === 'hml') return 'application/xml';
  return 'application/hwp+zip';
}

export function HangulApp({ win }: { win: WindowInstance }) {
  const notify = useSystemStore((s) => s.notify);
  const nodes = useVfsStore((s) => s.nodes);
  const getNode = useVfsStore((s) => s.getNode);
  const writeFile = useVfsStore((s) => s.writeFile);
  const getUniquePath = useVfsStore((s) => s.getUniquePath);
  const updateWindowTitle = useWindowStore((s) => s.updateWindowTitle);

  const mountRef = useRef<HTMLDivElement>(null);
  const editorRef = useRef<RhwpEditor | null>(null);
  const hwpctrlReadyRef = useRef(false);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const pendingLoadPathRef = useRef<string | null>(win.payload?.filePath ?? null);

  const [prefs, setPrefs] = useState<StudioPrefs>(() => loadStudioPrefs());
  const [reloadNonce, setReloadNonce] = useState(0);

  const [engineState, setEngineState] = useState<'loading' | 'ready' | 'error'>('loading');
  const [engineError, setEngineError] = useState<string | null>(null);
  const [busyLabel, setBusyLabel] = useState<string | null>(null);

  const [currentPath, setCurrentPath] = useState<string | null>(null);
  const [pageCount, setPageCount] = useState<number>(1);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

  // Side drawers & modals
  const [showFilesDrawer, setShowFilesDrawer] = useState(false);
  const [showFieldsDrawer, setShowFieldsDrawer] = useState(false);
  const [showEngineSettings, setShowEngineSettings] = useState(false);
  const [studioUrlDraft, setStudioUrlDraft] = useState(prefs.studioUrl);

  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsDir, setSaveAsDir] = useState<'/Documents' | '/Desktop'>('/Documents');
  const [saveAsName, setSaveAsName] = useState('새 문서');
  const [saveAsFormat, setSaveAsFormat] = useState<SaveFormat>('hwpx');

  // hwpctrl field mail-merge state
  const [fieldNames, setFieldNames] = useState<string[]>([]);
  const [fieldValues, setFieldValues] = useState<Record<string, string>>({});
  const [activeFieldName, setActiveFieldName] = useState<string | null>(null);
  const [newFieldName, setNewFieldName] = useState('');
  const [newFieldGuide, setNewFieldGuide] = useState('');

  const hwpVfsFiles = useMemo(
    () =>
      Object.values(nodes)
        .filter((n) => {
          if (n.type !== 'file' || n.path.startsWith('/Trash/') || isEncryptedNode(n)) return false;
          return isHwpNode(n) || getExtension(n.name) === 'pdf' || n.mimeType === 'application/pdf';
        })
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [nodes]
  );

  const refreshFields = useCallback(async () => {
    const editor = editorRef.current;
    if (!editor || !hwpctrlReadyRef.current) return;
    try {
      const raw = await editor.hwpctrl.call('GetFieldList', [0, 0]);
      let list: string[] = [];
      if (typeof raw === 'string' && raw.trim()) {
        list = raw
          .split(new RegExp(`[${String.fromCharCode(2)}${String.fromCharCode(0)},\\n]`))
          .map((s) => s.trim())
          .filter(Boolean);
      } else if (Array.isArray(raw)) {
        list = raw.map((s) => String(s).trim()).filter(Boolean);
      }
      const unique = Array.from(new Set(list));
      setFieldNames(unique);

      const vals: Record<string, string> = {};
      for (const name of unique) {
        try {
          const v = await editor.hwpctrl.call('GetFieldText', [name]);
          vals[name] = typeof v === 'string' ? v : '';
        } catch {
          vals[name] = '';
        }
      }
      setFieldValues(vals);
    } catch {
      // Field API unsupported or empty
    }
  }, []);

  const loadVfsFileIntoEditor = useCallback(
    async (filePath: string) => {
      const editor = editorRef.current;
      if (!editor) {
        pendingLoadPathRef.current = filePath;
        return;
      }
      const node = getNode(filePath);
      if (!node || node.type !== 'file' || isEncryptedNode(node)) return;

      setBusyLabel(`'${node.name}' 불러오는 중...`);
      try {
        const bytes = await nodeContentToUint8(node.content ?? '');
        const isPdf = getExtension(node.name) === 'pdf' || node.mimeType === 'application/pdf';
        const res = await editor.loadFile(bytes, node.name, {
          skipUnsavedGuard: true,
          suppressDialogs: !isPdf,
        });
        setPageCount(res?.pageCount ?? (await editor.pageCount().catch(() => 1)));
        if (isPdf) {
          // When importing a PDF, keep currentPath null so saving saves as .hwpx instead of overwriting the original .pdf
          const stem = node.name.replace(/\.pdf$/i, '');
          setCurrentPath(null);
          setSaveAsName(stem);
          setSaveAsFormat('hwpx');
          updateWindowTitle(win.id, `한글 (rhwp) — ${stem} (PDF 가져옴)`);
          notify('PDF 가져오기 완료', `'${node.name}'을 편집 가능한 한글 문서로 불러왔습니다.`, 'success');
        } else {
          setCurrentPath(node.path);
          const stem = node.name.replace(/\.(hwp|hwpx|hml)$/i, '');
          setSaveAsName(stem);
          setSaveAsFormat(inferFormat(node.name));
          updateWindowTitle(win.id, `한글 (rhwp) — ${node.name}`);
        }
        setShowFilesDrawer(false);
        void refreshFields();
      } catch (err) {
        const msg = err instanceof Error ? err.message : '문서를 열 수 없습니다.';
        notify('문서 열기 실패', msg, 'warning');
      } finally {
        setBusyLabel(null);
      }
    },
    [getNode, notify, refreshFields, updateWindowTitle, win.id]
  );

  // Mount @rhwp/editor iframe once (and reload only when user explicitly changes engine prefs or retries)
  useEffect(() => {
    const container = mountRef.current;
    if (!container) return;
    let cancelled = false;
    let instance: RhwpEditor | null = null;
    let offField: (() => void) | null = null;

    container.innerHTML = '';
    setEngineState('loading');
    setEngineError(null);
    hwpctrlReadyRef.current = false;

    const boot = async () => {
      try {
        try {
          instance = await createStudio(container, {
            studioUrl: prefs.studioUrl,
            renderer: prefs.renderer,
            plugins: ['hwpctrl'],
            requestTimeoutMs: 60_000,
            handshakeTimeoutMs: 2500,
          });
          hwpctrlReadyRef.current = true;
        } catch {
          if (cancelled) return;
          container.innerHTML = '';
          instance = await createEditor(container, {
            studioUrl: prefs.studioUrl,
            renderer: prefs.renderer,
            requestTimeoutMs: 60_000,
            handshakeTimeoutMs: 2500,
          });
          hwpctrlReadyRef.current = false;
        }

        if (cancelled) {
          instance.destroy();
          return;
        }

        editorRef.current = instance;
        try {
          offField = instance.onFieldChanged((ev) => {
            setActiveFieldName(ev.inField ? ev.name || `(필드 #${ev.fieldId})` : null);
          });
        } catch {
          // field-focus-events-v1 capability optional
        }

        setEngineState('ready');
        const count = await instance.pageCount().catch(() => 1);
        if (!cancelled) setPageCount(count);

        const pending = pendingLoadPathRef.current;
        if (pending && !cancelled) {
          pendingLoadPathRef.current = null;
          await loadVfsFileIntoEditor(pending);
        }
      } catch (err) {
        if (cancelled) return;
        const msg =
          err instanceof Error
            ? err.message
            : 'rhwp-studio WASM 엔진을 초기화하지 못했습니다.';
        setEngineError(msg);
        setEngineState('error');
      }
    };

    void boot();

    return () => {
      cancelled = true;
      offField?.();
      if (instance) {
        instance.destroy();
      } else if (editorRef.current) {
        editorRef.current.destroy();
      }
      editorRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefs.studioUrl, prefs.renderer, reloadNonce]);

  // React to file open payload triggered from Desktop / FilesApp / Spotlight
  useEffect(() => {
    const incoming = win.payload?.filePath;
    if (!incoming) return;
    if (incoming === currentPath && engineState === 'ready') return;
    if (engineState === 'ready') {
      void loadVfsFileIntoEditor(incoming);
    } else {
      pendingLoadPathRef.current = incoming;
    }
  }, [win.payload?.filePath, engineState, currentPath, loadVfsFileIntoEditor]);

  const exportDocumentBytes = async (fmt: SaveFormat): Promise<Uint8Array> => {
    const editor = editorRef.current;
    if (!editor) throw new Error('한글 엔진이 아직 준비되지 않았습니다.');
    if (fmt === 'hwp') return editor.exportHwp();
    if (fmt === 'hml') return editor.exportHml();
    return editor.exportHwpx();
  };

  const saveToVfsPath = async (targetPath: string, fmt: SaveFormat) => {
    const editor = editorRef.current;
    if (!editor) return;
    setBusyLabel(`VFS에 ${fmt.toUpperCase()} 저장 중...`);
    try {
      const bytes = await exportDocumentBytes(fmt);
      const mime = mimeForFormat(fmt);
      const dataUrl = uint8ToDataUrl(bytes, mime);
      const saved = await writeFile(targetPath, dataUrl, mime);
      setCurrentPath(saved.path);
      setLastSavedAt(Date.now());
      updateWindowTitle(win.id, `한글 (rhwp) — ${saved.name}`);
      await editor.notifySaved(saved.name).catch(() => undefined);
      setPageCount(await editor.pageCount().catch(() => pageCount));
      notify(
        'VFS 저장 완료',
        `'${saved.path}' (${formatBytes(bytes.byteLength)}) 저장됨 · Google Drive 자동 동기화 대기`,
        'success'
      );
    } catch (err) {
      const msg = err instanceof Error ? err.message : '문서 저장 중 오류가 발생했습니다.';
      notify('저장 실패', msg, 'warning');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleQuickSave = () => {
    if (engineState !== 'ready') return;
    if (currentPath && isHwpNode({ path: currentPath, name: getBaseName(currentPath), parentPath: null, type: 'file', mimeType: guessMimeType(currentPath), size: 0, createdAt: 0, updatedAt: 0 })) {
      void saveToVfsPath(currentPath, inferFormat(currentPath));
    } else {
      setSaveAsOpen(true);
    }
  };

  const handleSaveAsSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const stem = saveAsName.trim().replace(/[\\/]/g, '') || '새 문서';
    const fileName = stem.toLowerCase().endsWith(`.${saveAsFormat}`)
      ? stem
      : `${stem}.${saveAsFormat}`;
    const dest = joinPath(saveAsDir, fileName);
    setSaveAsOpen(false);
    void saveToVfsPath(dest, saveAsFormat);
  };

  const handleDownloadToPc = async (fmt: SaveFormat) => {
    if (engineState !== 'ready') return;
    setBusyLabel(`${fmt.toUpperCase()} 내보내는 중...`);
    try {
      const bytes = await exportDocumentBytes(fmt);
      const blob = new Blob([bytes as BlobPart], { type: mimeForFormat(fmt) });
      const url = URL.createObjectURL(blob);
      const base = (currentPath ? getBaseName(currentPath) : saveAsName || '새 문서').replace(
        /\.(hwp|hwpx|hml)$/i,
        ''
      );
      const a = document.createElement('a');
      a.href = url;
      a.download = `${base}.${fmt}`;
      a.click();
      setTimeout(() => URL.revokeObjectURL(url), 1500);
      notify('다운로드 완료', `'${base}.${fmt}' 파일을 PC로 저장했습니다.`, 'success');
    } catch (err) {
      notify('내보내기 실패', err instanceof Error ? err.message : '오류가 발생했습니다.', 'warning');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleVerifyHwp = async () => {
    const editor = editorRef.current;
    if (!editor) return;
    setBusyLabel('HWP 무결성 검증 중...');
    try {
      const res = await editor.exportHwpVerify();
      if (res.recovered && res.pageCountBefore === res.pageCountAfter) {
        notify(
          'HWP 검증 통과',
          `${formatBytes(res.bytesLen)} · ${res.pageCountBefore}쪽 → 재로드 ${res.pageCountAfter}쪽 완벽 일치`,
          'success'
        );
      } else {
        notify(
          'HWP 검증 주의',
          `복구: ${res.recovered ? '성공' : '실패'} (${res.pageCountBefore}쪽 → ${res.pageCountAfter}쪽). HWPX 저장을 권장합니다.`,
          'warning'
        );
      }
    } catch (err) {
      notify('검증 실패', err instanceof Error ? err.message : '검증을 실행할 수 없습니다.', 'warning');
    } finally {
      setBusyLabel(null);
    }
  };

  const handleNewDocument = async () => {
    const editor = editorRef.current;
    if (!editor) return;
    try {
      const res = await editor.commands.execute('file:new', {}, { allowDialog: true });
      if (res.ok) {
        setCurrentPath(null);
        setSaveAsName('새 문서');
        setPageCount(1);
        updateWindowTitle(win.id, '한글 (rhwp) — 새 문서');
        setFieldNames([]);
        setFieldValues({});
        return;
      }
    } catch {
      // Fallback: reload studio iframe cleanly
    }
    setCurrentPath(null);
    setSaveAsName('새 문서');
    updateWindowTitle(win.id, '한글 (rhwp) — 새 문서');
    setReloadNonce((n) => n + 1);
  };

  const handleImportPcFile = async (file: File) => {
    const mime = file.type || guessMimeType(file.name);
    const buf = await file.arrayBuffer();
    const bytes = new Uint8Array(buf);
    const dataUrl = uint8ToDataUrl(bytes, mime);
    const dest = getUniquePath('/Documents', file.name);
    const saved = await writeFile(dest, dataUrl, mime);
    notify('파일 가져오기 완료', `'${saved.path}'에 저장했습니다.`, 'info');
    await loadVfsFileIntoEditor(saved.path);
  };

  const handleApplyFields = async () => {
    const editor = editorRef.current;
    if (!editor || !hwpctrlReadyRef.current || fieldNames.length === 0) return;
    try {
      await editor.hwpctrl.batch((h) => {
        for (const name of fieldNames) {
          h.PutFieldText(name, fieldValues[name] ?? '');
        }
      });
      notify('누름틀 적용 완료', `${fieldNames.length}개 필드가 문서에 일괄 입력되었습니다.`, 'success');
    } catch (err) {
      notify('필드 적용 실패', err instanceof Error ? err.message : '오류가 발생했습니다.', 'warning');
    }
  };

  const handleInsertField = async (e: React.FormEvent) => {
    e.preventDefault();
    const editor = editorRef.current;
    if (!editor || !newFieldName.trim()) return;
    try {
      const res = await editor.commands.execute('insert:field', {
        name: newFieldName.trim(),
        guide: newFieldGuide.trim() || newFieldName.trim(),
        memo: '',
      });
      if (!res.ok && hwpctrlReadyRef.current) {
        await editor.hwpctrl.syncCursorFromCaret();
        await editor.hwpctrl.call('CreateField', [
          newFieldGuide.trim() || newFieldName.trim(),
          '',
          newFieldName.trim(),
        ]);
      }
      setNewFieldName('');
      setNewFieldGuide('');
      await refreshFields();
      notify('누름틀 삽입됨', `'${newFieldName.trim()}' 필드를 커서 위치에 넣었습니다.`, 'success');
    } catch (err) {
      notify('삽입 실패', err instanceof Error ? err.message : '커서를 본문에 둔 뒤 다시 시도하세요.', 'warning');
    }
  };

  const updatePrefs = (next: StudioPrefs) => {
    setPrefs(next);
    try {
      localStorage.setItem(STUDIO_PREFS_KEY, JSON.stringify(next));
    } catch {
      // Ignore storage errors
    }
  };

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, position: 'relative' }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          if (e.shiftKey) setSaveAsOpen(true);
          else handleQuickSave();
        }
      }}
    >
      {/* Slim AetherOS VFS & hwpctl Host Integration Bar */}
      <div
        className="app-toolbar"
        style={{
          height: 38,
          minHeight: 38,
          padding: '0 10px',
          gap: 6,
          flexWrap: 'nowrap',
          overflowX: 'auto',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
          <button
            type="button"
            className="os-btn"
            style={{ height: 26, fontSize: 11.5 }}
            disabled={engineState !== 'ready'}
            onClick={() => void handleNewDocument()}
            title="새 빈 한글 문서"
          >
            <FilePlus2 size={13} />
            <span>새 문서</span>
          </button>

          <button
            type="button"
            className={`os-btn ${showFilesDrawer ? 'os-btn-primary' : ''}`}
            style={{ height: 26, fontSize: 11.5 }}
            onClick={() => setShowFilesDrawer((v) => !v)}
            title="AetherOS VFS의 한글/PDF 문서 목록"
          >
            <FolderOpen size={13} />
            <span>VFS 열기 ({hwpVfsFiles.length})</span>
          </button>

          <button
            type="button"
            className="os-btn"
            style={{ height: 26, fontSize: 11.5 }}
            onClick={() => fileInputRef.current?.click()}
            title="내 PC에서 HWP/HWPX/HML/PDF 가져오기"
          >
            <Upload size={13} />
            <span>PC 열기</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".hwp,.hwpx,.hml,.pdf"
            style={{ display: 'none' }}
            onChange={(e) => {
              const f = e.target.files?.[0];
              if (f) {
                void handleImportPcFile(f);
                e.target.value = '';
              }
            }}
          />

          <button
            type="button"
            className="os-btn os-btn-primary"
            style={{ height: 26, fontSize: 11.5 }}
            disabled={engineState !== 'ready' || Boolean(busyLabel)}
            onClick={handleQuickSave}
            title="VFS에 저장 (Google Drive 자동 동기화)"
          >
            <Save size={13} />
            <span>VFS 저장</span>
          </button>

          <button
            type="button"
            className="os-btn"
            style={{ height: 26, fontSize: 11.5 }}
            disabled={engineState !== 'ready' || Boolean(busyLabel)}
            onClick={() => setSaveAsOpen((v) => !v)}
            title="다른 이름/형식(HWPX·HWP·HML)으로 VFS 저장"
          >
            <SaveAll size={13} />
            <span>다른 이름</span>
          </button>
        </div>

        <div
          style={{
            flex: 1,
            minWidth: 80,
            fontSize: 11.5,
            color: 'var(--text-secondary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            textAlign: 'center',
          }}
          title={currentPath ?? '미저장 문서'}
        >
          {busyLabel ? (
            <span style={{ color: '#38bdf8', fontWeight: 600 }}>{busyLabel}</span>
          ) : (
            <>
              <span style={{ fontWeight: 600, color: 'var(--text-primary)' }}>
                {currentPath ? getBaseName(currentPath) : '새 문서 (미저장)'}
              </span>
              <span style={{ opacity: 0.65 }}>
                {' '}· {pageCount}쪽
                {lastSavedAt
                  ? ` · ${new Date(lastSavedAt).toLocaleTimeString('ko-KR', {
                      hour: '2-digit',
                      minute: '2-digit',
                    })} 저장`
                  : ''}
              </span>
            </>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexShrink: 0 }}>
          <button
            type="button"
            className={`os-btn ${showFieldsDrawer ? 'os-btn-primary' : ''}`}
            style={{ height: 26, fontSize: 11.5 }}
            disabled={engineState !== 'ready'}
            onClick={() => {
              const next = !showFieldsDrawer;
              setShowFieldsDrawer(next);
              if (next) void refreshFields();
            }}
            title="hwpctl 누름틀(필드) 일괄 채우기 패널"
          >
            <FormInput size={13} />
            <span>누름틀</span>
          </button>

          <button
            type="button"
            className="os-btn"
            style={{ height: 26, fontSize: 11.5 }}
            disabled={engineState !== 'ready' || Boolean(busyLabel)}
            onClick={() => void handleDownloadToPc(saveAsFormat)}
            title="현재 문서를 PC로 다운로드"
          >
            <Download size={13} />
            <span>다운로드</span>
          </button>

          <button
            type="button"
            className="os-btn"
            style={{ height: 26, fontSize: 11.5, padding: '0 7px' }}
            disabled={engineState !== 'ready' || Boolean(busyLabel)}
            onClick={() => void handleVerifyHwp()}
            title="HWP 왕복 직렬화 무결성 검증"
          >
            <CheckCircle2 size={13} />
          </button>

          <button
            type="button"
            className={`os-btn ${showEngineSettings ? 'os-btn-primary' : ''}`}
            style={{ height: 26, padding: '0 7px' }}
            onClick={() => setShowEngineSettings((v) => !v)}
            title="rhwp 엔진 렌더러 및 URL 설정"
          >
            <Settings2 size={13} />
          </button>
        </div>
      </div>

      {/* Inline Save-As Bar */}
      {saveAsOpen && (
        <form
          onSubmit={handleSaveAsSubmit}
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 8,
            padding: '8px 12px',
            background: 'var(--surface-panel)',
            borderBottom: '1px solid var(--border-subtle)',
            fontSize: 12,
          }}
        >
          <span style={{ fontWeight: 700 }}>VFS에 저장:</span>
          <select
            className="os-input"
            style={{ height: 28 }}
            value={saveAsDir}
            onChange={(e) => setSaveAsDir(e.target.value as '/Documents' | '/Desktop')}
          >
            <option value="/Documents">/Documents</option>
            <option value="/Desktop">/Desktop (바탕화면)</option>
          </select>
          <input
            autoFocus
            className="os-input"
            style={{ height: 28, flex: '1 1 180px' }}
            value={saveAsName}
            onChange={(e) => setSaveAsName(e.target.value)}
            placeholder="파일 이름"
            required
          />
          <select
            className="os-input"
            style={{ height: 28 }}
            value={saveAsFormat}
            onChange={(e) => setSaveAsFormat(e.target.value as SaveFormat)}
          >
            <option value="hwpx">.hwpx (표준·권장)</option>
            <option value="hwp">.hwp (한글 5.0)</option>
            <option value="hml">.hml (HWPML XML)</option>
          </select>
          <button type="submit" className="os-btn os-btn-primary" style={{ height: 28 }}>
            저장
          </button>
          <button
            type="button"
            className="os-btn"
            style={{ height: 28 }}
            onClick={() => setSaveAsOpen(false)}
          >
            취소
          </button>
        </form>
      )}

      {/* Engine Settings Popover Bar */}
      {showEngineSettings && (
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            flexWrap: 'wrap',
            gap: 10,
            padding: '8px 12px',
            background: 'var(--surface-sidebar)',
            borderBottom: '1px solid var(--border-subtle)',
            fontSize: 12,
          }}
        >
          <label style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontWeight: 600 }}>렌더러:</span>
            <select
              className="os-input"
              style={{ height: 27 }}
              value={prefs.renderer}
              onChange={(e) =>
                updatePrefs({ ...prefs, renderer: e.target.value as RendererMode })
              }
            >
              <option value="canvas2d">Canvas2D (기본·호환성 최고)</option>
              <option value="auto">Auto (문서별 CanvasKit 자동)</option>
              <option value="canvaskit">CanvasKit (Skia WASM)</option>
            </select>
          </label>

          <label style={{ display: 'flex', alignItems: 'center', gap: 6, flex: '1 1 240px' }}>
            <span style={{ fontWeight: 600, whiteSpace: 'nowrap' }}>Studio URL:</span>
            <input
              className="os-input"
              style={{ height: 27, flex: 1, fontFamily: 'var(--font-mono)', fontSize: 11.5 }}
              value={studioUrlDraft}
              onChange={(e) => setStudioUrlDraft(e.target.value)}
            />
          </label>

          <button
            type="button"
            className="os-btn os-btn-primary"
            style={{ height: 27 }}
            onClick={() => {
              updatePrefs({ ...prefs, studioUrl: studioUrlDraft.trim() || DEFAULT_STUDIO_URL });
              setShowEngineSettings(false);
            }}
          >
            적용 및 재시작
          </button>

          <a
            href={prefs.studioUrl}
            target="_blank"
            rel="noreferrer"
            className="os-btn"
            style={{ height: 27, textDecoration: 'none' }}
          >
            <ExternalLink size={12} />
            <span>새 탭 열기</span>
          </a>
        </div>
      )}

      {/* Main Split: Optional VFS Drawer + Stable rhwp-studio Mount + Optional Fields Drawer */}
      <div style={{ flex: 1, minHeight: 0, display: 'flex', position: 'relative', overflow: 'hidden' }}>
        {showFilesDrawer && (
          <aside className="app-sidebar" style={{ width: 220, minWidth: 200 }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '4px 8px 6px',
              }}
            >
              <span className="sidebar-section-label" style={{ padding: 0 }}>
                VFS 한글 / PDF 문서
              </span>
              <button
                type="button"
                className="win-tool-btn"
                style={{ width: 20, height: 20 }}
                onClick={() => setShowFilesDrawer(false)}
              >
                <X size={12} />
              </button>
            </div>
            {hwpVfsFiles.length === 0 ? (
              <div style={{ padding: 12, fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                VFS에 저장된 <code>.hwp</code> / <code>.hwpx</code> / <code>.hml</code> /{' '}
                <code>.pdf</code> 파일이 없습니다.
                <br />
                상단 <strong>PC 열기</strong>로 파일을 가져오거나 새 문서를 작성해 저장하세요.
              </div>
            ) : (
              hwpVfsFiles.map((f) => {
                const isPdf = getExtension(f.name) === 'pdf';
                return (
                  <button
                    key={f.path}
                    type="button"
                    className={`sidebar-nav-btn ${currentPath === f.path ? 'is-active' : ''}`}
                    onClick={() => void loadVfsFileIntoEditor(f.path)}
                    title={f.path}
                  >
                    <FileText size={14} color={isPdf ? '#fb7185' : '#3b82f6'} />
                    <div style={{ minWidth: 0, flex: 1 }}>
                      <div
                        style={{
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {f.name}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                        {formatBytes(f.size)} {isPdf ? '· PDF 변환' : ''}
                      </div>
                    </div>
                  </button>
                );
              })
            )}
          </aside>
        )}

        {/* Stable iframe host — never conditionally unmounted so WASM state stays alive */}
        <div style={{ flex: 1, minWidth: 0, minHeight: 0, position: 'relative', background: '#ffffff' }}>
          <div ref={mountRef} style={{ width: '100%', height: '100%' }} />

          {engineState === 'loading' && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'rgba(13, 20, 31, 0.9)',
                color: '#f8fafc',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                padding: 24,
                textAlign: 'center',
              }}
            >
              <RefreshCw size={28} className="os-spin" color="#38bdf8" />
              <div style={{ fontSize: 15, fontWeight: 700 }}>
                한글 (rhwp-studio) 엔진을 불러오는 중입니다...
              </div>
              <div style={{ fontSize: 12.5, color: '#94a3b8', maxWidth: 420, lineHeight: 1.6 }}>
                Rust + WebAssembly 기반의 완전한 HWP/HWPX 조판·편집 엔진을 초기화하고 있습니다.
                최초 1회 로드 시 약 25MB의 WASM 모듈이 브라우저에 캐시됩니다.
              </div>
            </div>
          )}

          {engineState === 'error' && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                background: 'var(--surface-window)',
                color: 'var(--text-primary)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 12,
                padding: 28,
                textAlign: 'center',
              }}
            >
              <AlertCircle size={32} color="#fb7185" />
              <div style={{ fontSize: 15.5, fontWeight: 700 }}>
                rhwp-studio 엔진에 연결하지 못했습니다
              </div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', maxWidth: 440, lineHeight: 1.6 }}>
                {engineError}
                <br />
                오프라인 상태이거나 외부 <code>{prefs.studioUrl}</code> 접근이 차단된 환경일 수 있습니다.
              </div>
              <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
                <button
                  type="button"
                  className="os-btn os-btn-primary"
                  onClick={() => setReloadNonce((n) => n + 1)}
                >
                  <RefreshCw size={13.5} />
                  <span>다시 시도</span>
                </button>
                <a
                  href={prefs.studioUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="os-btn"
                  style={{ textDecoration: 'none' }}
                >
                  <ExternalLink size={13.5} />
                  <span>새 탭에서 열기</span>
                </a>
              </div>
            </div>
          )}
        </div>

        {/* Right Drawer: hwpctl 누름틀(필드) 일괄 입력 */}
        {showFieldsDrawer && (
          <aside
            style={{
              width: 248,
              minWidth: 230,
              borderLeft: '1px solid var(--border-subtle)',
              background: 'var(--surface-sidebar)',
              padding: 12,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              overflowY: 'auto',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12.5, fontWeight: 700 }}>누름틀 (필드) 채우기</span>
              <div style={{ display: 'flex', gap: 3 }}>
                <button
                  type="button"
                  className="win-tool-btn"
                  style={{ width: 22, height: 22 }}
                  title="필드 목록 새로고침"
                  onClick={() => void refreshFields()}
                >
                  <RefreshCw size={12} />
                </button>
                <button
                  type="button"
                  className="win-tool-btn"
                  style={{ width: 22, height: 22 }}
                  onClick={() => setShowFieldsDrawer(false)}
                >
                  <X size={12} />
                </button>
              </div>
            </div>

            {activeFieldName && (
              <div
                style={{
                  fontSize: 11.5,
                  padding: '6px 8px',
                  borderRadius: 7,
                  background: 'var(--accent-soft)',
                  color: 'var(--text-primary)',
                }}
              >
                현재 커서 위치: <strong>{activeFieldName}</strong>
              </div>
            )}

            <form
              onSubmit={(e) => void handleInsertField(e)}
              style={{
                display: 'flex',
                flexDirection: 'column',
                gap: 6,
                padding: 9,
                borderRadius: 9,
                background: 'var(--surface-panel)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <div style={{ fontSize: 11.5, fontWeight: 600 }}>커서에 새 누름틀 넣기</div>
              <input
                className="os-input"
                style={{ height: 26, fontSize: 11.5 }}
                placeholder="필드 이름 (예: 기안자)"
                value={newFieldName}
                onChange={(e) => setNewFieldName(e.target.value)}
                required
              />
              <input
                className="os-input"
                style={{ height: 26, fontSize: 11.5 }}
                placeholder="안내문 (선택)"
                value={newFieldGuide}
                onChange={(e) => setNewFieldGuide(e.target.value)}
              />
              <button type="submit" className="os-btn" style={{ height: 26, fontSize: 11.5 }}>
                <Plus size={12} />
                <span>누름틀 삽입</span>
              </button>
            </form>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 8, flex: 1 }}>
              {fieldNames.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                  문서에 등록된 누름틀이 없습니다. 양식 문서를 열거나 위에서 새 누름틀을 추가해 보세요.
                </div>
              ) : (
                fieldNames.map((name) => (
                  <label
                    key={name}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: 4,
                      fontSize: 11.5,
                      fontWeight: 600,
                    }}
                  >
                    <span
                      style={{
                        color: activeFieldName === name ? 'var(--accent)' : 'var(--text-secondary)',
                      }}
                    >
                      {name}
                    </span>
                    <input
                      className="os-input"
                      style={{ height: 28, fontSize: 12 }}
                      value={fieldValues[name] ?? ''}
                      onChange={(e) =>
                        setFieldValues((prev) => ({ ...prev, [name]: e.target.value }))
                      }
                      placeholder={`${name} 입력`}
                    />
                  </label>
                ))
              )}
            </div>

            {fieldNames.length > 0 && (
              <button
                type="button"
                className="os-btn os-btn-primary"
                onClick={() => void handleApplyFields()}
              >
                일괄 적용 ({fieldNames.length}개)
              </button>
            )}
          </aside>
        )}
      </div>
    </div>
  );
}
