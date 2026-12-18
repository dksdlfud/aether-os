import {
  AlertCircle,
  CheckCircle2,
  Download,
  FilePlus2,
  FolderOpen,
  Loader2,
  Save,
  SaveAll,
  Upload,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { VfsNode, WindowInstance } from '../../os/types';
import {
  formatBytes,
  getBaseName,
  isEncryptedNode,
  joinPath,
} from '../../os/vfs/pathUtils';
import {
  dataUrlToUint8,
  downloadBytes,
  type OfficeFormat,
  OFFICE_MIMES,
  toUint8Array,
  uint8ToDataUrl,
} from './officeUtils';

export interface OfficeEditorRenderProps {
  docKey: number;
  bytes: Uint8Array;
  fileName: string;
  currentPath: string | null;
  onSaveBytes: (data: Uint8Array | ArrayBuffer) => Promise<void>;
  onSaveStateText: (text: string | null) => void;
  onReady: () => void;
  onError: (message: string) => void;
}

interface OfficeShellProps {
  win: WindowInstance;
  format: OfficeFormat;
  appLabel: string;
  defaultStem: string;
  accept: string;
  accentColor: string;
  matchesNode: (node: VfsNode) => boolean;
  createBlank: () => Promise<Uint8Array>;
  requestSave: () => Promise<Uint8Array | ArrayBuffer | null>;
  children: (props: OfficeEditorRenderProps) => React.ReactNode;
}

export function OfficeShell({
  win,
  format,
  appLabel,
  defaultStem,
  accept,
  accentColor,
  matchesNode,
  createBlank,
  requestSave,
  children,
}: OfficeShellProps) {
  const notify = useSystemStore((s) => s.notify);
  const nodes = useVfsStore((s) => s.nodes);
  const getNode = useVfsStore((s) => s.getNode);
  const writeFile = useVfsStore((s) => s.writeFile);
  const getUniquePath = useVfsStore((s) => s.getUniquePath);
  const updateWindowTitle = useWindowStore((s) => s.updateWindowTitle);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const initializedPathRef = useRef<string | null | undefined>(undefined);
  const currentPathRef = useRef<string | null>(null);
  const pendingSaveTargetRef = useRef<string | null>(null);
  const pendingDownloadRef = useRef(false);
  const fileNameRef = useRef(`${defaultStem}.${format}`);

  const [docKey, setDocKey] = useState(0);
  const [bytes, setBytes] = useState<Uint8Array | null>(null);
  const [currentPath, setCurrentPath] = useState<string | null>(null);
  const [fileName, setFileName] = useState(`${defaultStem}.${format}`);

  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);
  const [busyLabel, setBusyLabel] = useState<string | null>('새 문서 준비 중...');
  const [saveStateText, setSaveStateText] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

  const [showFilesDrawer, setShowFilesDrawer] = useState(false);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsDir, setSaveAsDir] = useState<'/Documents' | '/Desktop'>('/Documents');
  const [saveAsName, setSaveAsName] = useState(defaultStem);

  useEffect(() => {
    currentPathRef.current = currentPath;
  }, [currentPath]);

  useEffect(() => {
    fileNameRef.current = fileName;
  }, [fileName]);

  const mimeType = OFFICE_MIMES[format];

  const matchingVfsFiles = useMemo(
    () =>
      Object.values(nodes)
        .filter((n) => n.type === 'file' && !n.path.startsWith('/Trash/') && !isEncryptedNode(n) && matchesNode(n))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [matchesNode, nodes]
  );

  const openDocument = useCallback(
    (nextBytes: Uint8Array, nextName: string, nextPath: string | null) => {
      setEngineReady(false);
      setEngineError(null);
      setBusyLabel(null);
      setSaveStateText(null);
      setBytes(nextBytes);
      setFileName(nextName);
      setCurrentPath(nextPath);
      setSaveAsName(nextName.replace(new RegExp(`\\.${format}$`, 'i'), '') || defaultStem);
      setDocKey((k) => k + 1);
      updateWindowTitle(win.id, `${appLabel} — ${nextName}`);
    },
    [appLabel, defaultStem, format, updateWindowTitle, win.id]
  );

  const handleNewDocument = useCallback(async () => {
    setBusyLabel('새 문서 생성 중...');
    try {
      const blank = await createBlank();
      openDocument(blank, `${defaultStem}.${format}`, null);
      setLastSavedAt(null);
      setShowFilesDrawer(false);
      setSaveAsOpen(false);
    } catch (err) {
      const msg = err instanceof Error ? err.message : '새 문서를 만들 수 없습니다.';
      setEngineError(msg);
      setBusyLabel(null);
    }
  }, [createBlank, defaultStem, format, openDocument]);

  const handleOpenVfsFile = useCallback(
    (filePath: string) => {
      const node = getNode(filePath);
      if (!node || node.type !== 'file' || isEncryptedNode(node)) return;
      try {
        const raw = dataUrlToUint8(node.content ?? '');
        openDocument(raw, node.name, node.path);
        setShowFilesDrawer(false);
        setSaveAsOpen(false);
      } catch (err) {
        const msg = err instanceof Error ? err.message : '파일을 열 수 없습니다.';
        notify('문서 열기 실패', msg, 'warning');
      }
    },
    [getNode, notify, openDocument]
  );

  const handleImportPcFile = useCallback(
    async (file: File) => {
      setBusyLabel(`'${file.name}' 불러오는 중...`);
      try {
        const buf = await file.arrayBuffer();
        const raw = new Uint8Array(buf);
        openDocument(raw, file.name, null);
        setShowFilesDrawer(false);
        setSaveAsOpen(false);
        notify('PC 파일 열기', `'${file.name}'을 열었습니다. 저장하면 VFS에 보관됩니다.`, 'info');
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'PC 파일을 읽을 수 없습니다.';
        notify('열기 실패', msg, 'warning');
        setBusyLabel(null);
      }
    },
    [notify, openDocument]
  );

  // Initial document load & react to singleton window payload changes
  useEffect(() => {
    const requestedPath = win.payload?.filePath ?? null;
    if (initializedPathRef.current === requestedPath) return;
    initializedPathRef.current = requestedPath;

    if (requestedPath) {
      const node = getNode(requestedPath);
      if (node && node.type === 'file' && !isEncryptedNode(node)) {
        handleOpenVfsFile(requestedPath);
        return;
      }
    }
    void handleNewDocument();
  }, [getNode, handleNewDocument, handleOpenVfsFile, win.payload?.filePath]);

  const persistBytes = useCallback(
    async (data: Uint8Array | ArrayBuffer) => {
      const raw = toUint8Array(data);

      if (pendingDownloadRef.current) {
        pendingDownloadRef.current = false;
        downloadBytes(raw, fileNameRef.current, mimeType);
        setBusyLabel(null);
        notify('다운로드 완료', `'${fileNameRef.current}'을 저장했습니다.`, 'success');
        return;
      }

      const explicitTarget = pendingSaveTargetRef.current;
      pendingSaveTargetRef.current = null;
      const targetPath = explicitTarget ?? currentPathRef.current;

      if (!targetPath) {
        setBusyLabel(null);
        setSaveAsOpen(true);
        return;
      }

      try {
        const dataUrl = uint8ToDataUrl(raw, mimeType);
        await writeFile(targetPath, dataUrl, mimeType);
        const savedName = getBaseName(targetPath);
        setCurrentPath(targetPath);
        setFileName(savedName);
        setLastSavedAt(Date.now());
        setSaveStateText(null);
        setSaveAsOpen(false);
        updateWindowTitle(win.id, `${appLabel} — ${savedName}`);
        if (explicitTarget) {
          notify('VFS 저장 완료', `'${targetPath}'에 저장했습니다. (Google Drive 자동 동기화)`, 'success');
        }
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'VFS 저장 중 오류가 발생했습니다.';
        notify('저장 실패', msg, 'warning');
      } finally {
        setBusyLabel(null);
      }
    },
    [appLabel, mimeType, notify, updateWindowTitle, win.id, writeFile]
  );

  const triggerEditorSave = useCallback(
    async (opts: { targetPath?: string; download?: boolean }) => {
      if (!engineReady || busyLabel) return;
      pendingSaveTargetRef.current = opts.targetPath ?? null;
      pendingDownloadRef.current = Boolean(opts.download);
      setBusyLabel(opts.download ? '파일 내보내는 중...' : '저장 중...');
      try {
        const direct = await requestSave();
        // BetterOffice editors invoke onSave during save(); if they didn't consume the pending flag
        // and returned bytes directly, persist them here as a fallback.
        if (direct && (pendingDownloadRef.current || pendingSaveTargetRef.current || opts.targetPath === undefined)) {
          if (pendingDownloadRef.current || pendingSaveTargetRef.current) {
            await persistBytes(direct);
          } else {
            setBusyLabel(null);
          }
        } else {
          setBusyLabel(null);
        }
      } catch (err) {
        pendingSaveTargetRef.current = null;
        pendingDownloadRef.current = false;
        setBusyLabel(null);
        const msg = err instanceof Error ? err.message : '문서를 저장할 수 없습니다.';
        notify('저장 실패', msg, 'warning');
      }
    },
    [busyLabel, engineReady, notify, persistBytes, requestSave]
  );

  const handleQuickSave = useCallback(() => {
    if (currentPath) {
      void triggerEditorSave({ targetPath: currentPath });
    } else {
      setSaveAsOpen(true);
    }
  }, [currentPath, triggerEditorSave]);

  const handleConfirmSaveAs = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const cleaned = saveAsName
        .trim()
        .replace(/[/\\:*?"<>|]/g, '_')
        .replace(new RegExp(`\\.${format}$`, 'i'), '');
      const stem = cleaned || defaultStem;
      const desired = joinPath(saveAsDir, `${stem}.${format}`);
      const target = getNode(desired) ? getUniquePath(saveAsDir, `${stem}.${format}`) : desired;
      void triggerEditorSave({ targetPath: target });
    },
    [defaultStem, format, getNode, getUniquePath, saveAsDir, saveAsName, triggerEditorSave]
  );

  const handleDownload = useCallback(() => {
    void triggerEditorSave({ download: true });
  }, [triggerEditorSave]);

  const handleEditorReady = useCallback(() => {
    setEngineReady(true);
    setEngineError(null);
  }, []);

  const handleEditorError = useCallback((message: string) => {
    setEngineError(message);
    setBusyLabel(null);
  }, []);

  const formattedSavedTime = useMemo(() => {
    if (!lastSavedAt) return null;
    return new Date(lastSavedAt).toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }, [lastSavedAt]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        background: 'var(--surface-window)',
        color: 'var(--text-primary)',
        overflow: 'hidden',
      }}
    >
      {/* Slim AetherOS VFS toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '5px 8px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--surface-titlebar)',
          flexShrink: 0,
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, flexWrap: 'wrap' }}>
          <button
            type="button"
            className="os-btn"
            style={{ height: 26, fontSize: 11.5 }}
            onClick={() => void handleNewDocument()}
            title={`새 .${format} 문서`}
          >
            <FilePlus2 size={13} />
            <span>새 문서</span>
          </button>

          <button
            type="button"
            className={`os-btn ${showFilesDrawer ? 'os-btn-primary' : ''}`}
            style={{ height: 26, fontSize: 11.5 }}
            onClick={() => setShowFilesDrawer((v) => !v)}
            title={`AetherOS VFS의 .${format} 파일 목록`}
          >
            <FolderOpen size={13} />
            <span>VFS 열기 ({matchingVfsFiles.length})</span>
          </button>

          <button
            type="button"
            className="os-btn"
            style={{ height: 26, fontSize: 11.5 }}
            onClick={() => fileInputRef.current?.click()}
            title={`내 PC에서 .${format} 파일 열기`}
          >
            <Upload size={13} />
            <span>PC 열기</span>
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept={accept}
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
            style={{ height: 26, fontSize: 11.5, background: accentColor, borderColor: accentColor }}
            disabled={!engineReady || Boolean(busyLabel)}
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
            disabled={!engineReady || Boolean(busyLabel)}
            onClick={() => setSaveAsOpen((v) => !v)}
            title="다른 이름으로 VFS 저장"
          >
            <SaveAll size={13} />
            <span>다른 이름</span>
          </button>

          <button
            type="button"
            className="os-btn"
            style={{ height: 26, fontSize: 11.5 }}
            disabled={!engineReady || Boolean(busyLabel)}
            onClick={handleDownload}
            title={`내 PC로 .${format} 다운로드`}
          >
            <Download size={13} />
            <span>다운로드</span>
          </button>
        </div>

        <div
          style={{
            flex: 1,
            minWidth: 90,
            fontSize: 11.5,
            color: 'var(--text-secondary)',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
            textAlign: 'right',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 6,
          }}
        >
          {busyLabel ? (
            <>
              <Loader2 size={12} className="spin" />
              <span>{busyLabel}</span>
            </>
          ) : saveStateText ? (
            <span>{saveStateText}</span>
          ) : formattedSavedTime ? (
            <>
              <CheckCircle2 size={12} style={{ color: '#22c55e', flexShrink: 0 }} />
              <span>
                {currentPath} · {formattedSavedTime}
              </span>
            </>
          ) : (
            <span>{currentPath ?? `${fileName} (미저장)`}</span>
          )}
        </div>
      </div>

      {/* Inline Save-As bar */}
      {saveAsOpen && (
        <form
          onSubmit={handleConfirmSaveAs}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 10px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--surface-panel)',
            flexShrink: 0,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 11.5, fontWeight: 600 }}>VFS 저장 위치</span>
          <select
            className="os-input"
            style={{ height: 26, fontSize: 11.5, width: 120 }}
            value={saveAsDir}
            onChange={(e) => setSaveAsDir(e.target.value as '/Documents' | '/Desktop')}
          >
            <option value="/Documents">/Documents</option>
            <option value="/Desktop">/Desktop</option>
          </select>
          <input
            className="os-input"
            style={{ height: 26, fontSize: 11.5, flex: 1, minWidth: 160 }}
            value={saveAsName}
            onChange={(e) => setSaveAsName(e.target.value)}
            placeholder={defaultStem}
            autoFocus
          />
          <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>.{format}</span>
          <button type="submit" className="os-btn os-btn-primary" style={{ height: 26, fontSize: 11.5 }}>
            저장
          </button>
          <button
            type="button"
            className="os-btn"
            style={{ height: 26, fontSize: 11.5, padding: '0 6px' }}
            onClick={() => setSaveAsOpen(false)}
          >
            <X size={13} />
          </button>
        </form>
      )}

      {/* Main area: optional VFS drawer + BetterOffice editor */}
      <div style={{ display: 'flex', flex: 1, minHeight: 0, position: 'relative' }}>
        {showFilesDrawer && (
          <aside
            style={{
              width: 240,
              flexShrink: 0,
              borderRight: '1px solid var(--border-subtle)',
              background: 'var(--surface-panel)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                padding: '8px 10px',
                borderBottom: '1px solid var(--border-subtle)',
                fontSize: 12,
                fontWeight: 600,
              }}
            >
              <span>VFS .{format.toUpperCase()} 파일</span>
              <button
                type="button"
                className="os-btn"
                style={{ height: 22, width: 22, padding: 0, justifyContent: 'center' }}
                onClick={() => setShowFilesDrawer(false)}
              >
                <X size={12} />
              </button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 6 }}>
              {matchingVfsFiles.length === 0 ? (
                <div style={{ padding: 12, fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  VFS에 저장된 <code>.{format}</code> 파일이 없습니다.
                  <br />
                  새 문서를 작성해 저장하거나 <strong>PC 열기</strong>로 가져오세요.
                </div>
              ) : (
                matchingVfsFiles.map((node) => {
                  const active = node.path === currentPath;
                  return (
                    <button
                      key={node.path}
                      type="button"
                      onClick={() => handleOpenVfsFile(node.path)}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '7px 8px',
                        borderRadius: 6,
                        border: 'none',
                        background: active ? 'var(--accent-soft)' : 'transparent',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        marginBottom: 2,
                      }}
                    >
                      <div
                        style={{
                          fontSize: 12,
                          fontWeight: active ? 600 : 500,
                          overflow: 'hidden',
                          textOverflow: 'ellipsis',
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {node.name}
                      </div>
                      <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                        {node.parentPath} · {formatBytes(node.size)}
                      </div>
                    </button>
                  );
                })
              )}
            </div>
          </aside>
        )}

        <div
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: 0,
            position: 'relative',
            background: '#ffffff',
            color: '#0f172a',
          }}
        >
          {engineError && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                zIndex: 20,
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
              <AlertCircle size={28} color="#f59e0b" />
              <div style={{ fontSize: 14, fontWeight: 600 }}>{appLabel} 엔진 오류</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)', maxWidth: 420 }}>{engineError}</div>
              <button type="button" className="os-btn os-btn-primary" onClick={() => void handleNewDocument()}>
                새 문서로 다시 시작
              </button>
            </div>
          )}

          {bytes ? (
            children({
              docKey,
              bytes,
              fileName,
              currentPath,
              onSaveBytes: persistBytes,
              onSaveStateText: setSaveStateText,
              onReady: handleEditorReady,
              onError: handleEditorError,
            })
          ) : (
            <div
              style={{
                width: '100%',
                height: '100%',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 8,
                fontSize: 13,
                color: '#475569',
              }}
            >
              <Loader2 size={18} className="spin" />
              <span>{appLabel} 엔진을 불러오는 중...</span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
