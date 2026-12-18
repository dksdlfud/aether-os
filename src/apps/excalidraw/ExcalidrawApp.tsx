import {
  Excalidraw,
  exportToBlob,
  exportToSvg,
  serializeAsJSON,
} from '@excalidraw/excalidraw';
import '@excalidraw/excalidraw/index.css';
import type { ExcalidrawImperativeAPI } from '@excalidraw/excalidraw/types';
import {
  CheckCircle2,
  Download,
  FilePlus2,
  FolderOpen,
  Image as ImageIcon,
  Save,
  SaveAll,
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
  isEncryptedNode,
  joinPath,
} from '../../os/vfs/pathUtils';
import { downloadBytes, uint8ToDataUrl } from '../office/officeUtils';

const EXCALIDRAW_MIME = 'application/vnd.excalidraw+json';

export default function ExcalidrawApp({ win }: { win: WindowInstance }) {
  const theme = useSystemStore((s) => s.theme);
  const notify = useSystemStore((s) => s.notify);
  const nodes = useVfsStore((s) => s.nodes);
  const getNode = useVfsStore((s) => s.getNode);
  const writeFile = useVfsStore((s) => s.writeFile);
  const getUniquePath = useVfsStore((s) => s.getUniquePath);
  const updateWindowTitle = useWindowStore((s) => s.updateWindowTitle);

  const [api, setApi] = useState<ExcalidrawImperativeAPI | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadedPathRef = useRef<string | null | undefined>(undefined);

  const [currentPath, setCurrentPath] = useState<string | null>(null);
  const [fileName, setFileName] = useState('새 다이어그램.excalidraw');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [showDrawer, setShowDrawer] = useState(false);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsDir, setSaveAsDir] = useState<'/Documents' | '/Pictures' | '/Desktop'>('/Documents');
  const [saveAsName, setSaveAsName] = useState('새 다이어그램');
  const [sceneKey, setSceneKey] = useState(0);
  const [initialData, setInitialData] = useState<Record<string, unknown> | null>(null);

  const excalidrawFiles = useMemo(
    () =>
      Object.values(nodes)
        .filter(
          (n) =>
            n.type === 'file' &&
            !n.path.startsWith('/Trash/') &&
            !isEncryptedNode(n) &&
            getExtension(n.name) === 'excalidraw'
        )
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [nodes]
  );

  const loadJsonScene = useCallback(
    (rawJson: string, name: string, path: string | null) => {
      try {
        const parsed = JSON.parse(rawJson) as Record<string, unknown>;
        setInitialData({
          elements: Array.isArray(parsed.elements) ? parsed.elements : [],
          appState: {
            ...(typeof parsed.appState === 'object' && parsed.appState ? parsed.appState : {}),
            collaborators: new Map(),
          },
          files: typeof parsed.files === 'object' && parsed.files ? parsed.files : {},
        });
        setCurrentPath(path);
        setFileName(name);
        setSaveAsName(name.replace(/\.excalidraw$/i, '') || '새 다이어그램');
        setSceneKey((k) => k + 1);
        setShowDrawer(false);
        setSaveAsOpen(false);
        updateWindowTitle(win.id, `Excalidraw — ${name}`);
      } catch (err) {
        notify('열기 실패', err instanceof Error ? err.message : '유효한 .excalidraw 파일이 아닙니다.', 'warning');
      }
    },
    [notify, updateWindowTitle, win.id]
  );

  useEffect(() => {
    const reqPath = win.payload?.filePath ?? null;
    if (loadedPathRef.current === reqPath) return;
    loadedPathRef.current = reqPath;
    if (reqPath) {
      const node = getNode(reqPath);
      if (node && node.type === 'file' && node.content) {
        loadJsonScene(node.content, node.name, node.path);
        return;
      }
    }
    updateWindowTitle(win.id, `Excalidraw — ${fileName}`);
  }, [fileName, getNode, loadJsonScene, updateWindowTitle, win.id, win.payload?.filePath]);

  const handleNew = useCallback(() => {
    setInitialData(null);
    setCurrentPath(null);
    setFileName('새 다이어그램.excalidraw');
    setSaveAsName('새 다이어그램');
    setLastSavedAt(null);
    setSceneKey((k) => k + 1);
    setShowDrawer(false);
    setSaveAsOpen(false);
    updateWindowTitle(win.id, 'Excalidraw — 새 다이어그램.excalidraw');
  }, [updateWindowTitle, win.id]);

  const saveToPath = useCallback(
    async (targetPath: string) => {
      if (!api) return;
      try {
        const json = serializeAsJSON(
          api.getSceneElements(),
          api.getAppState(),
          api.getFiles(),
          'local'
        );
        await writeFile(targetPath, json, EXCALIDRAW_MIME);
        const savedName = getBaseName(targetPath);
        setCurrentPath(targetPath);
        setFileName(savedName);
        setLastSavedAt(Date.now());
        setSaveAsOpen(false);
        updateWindowTitle(win.id, `Excalidraw — ${savedName}`);
        notify('저장 완료', `'${targetPath}'에 저장했습니다.`, 'success');
      } catch (err) {
        notify('저장 실패', err instanceof Error ? err.message : '저장에 실패했습니다.', 'warning');
      }
    },
    [api, notify, updateWindowTitle, win.id, writeFile]
  );

  const handleQuickSave = useCallback(() => {
    if (currentPath) {
      void saveToPath(currentPath);
    } else {
      setSaveAsOpen(true);
    }
  }, [currentPath, saveToPath]);

  const handleConfirmSaveAs = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const stem =
        saveAsName
          .trim()
          .replace(/[/\\:*?"<>|]/g, '_')
          .replace(/\.excalidraw$/i, '') || '새 다이어그램';
      const desired = joinPath(saveAsDir, `${stem}.excalidraw`);
      const target = getNode(desired) ? getUniquePath(saveAsDir, `${stem}.excalidraw`) : desired;
      void saveToPath(target);
    },
    [getNode, getUniquePath, saveAsDir, saveAsName, saveToPath]
  );

  const handleExportPng = useCallback(async () => {
    if (!api) return;
    try {
      const blob = await exportToBlob({
        elements: api.getSceneElements(),
        appState: { ...api.getAppState(), exportWithDarkMode: theme === 'dark' },
        files: api.getFiles(),
        mimeType: 'image/png',
      });
      const bytes = new Uint8Array(await blob.arrayBuffer());
      const stem = fileName.replace(/\.excalidraw$/i, '') || 'diagram';
      const pngPath = getUniquePath('/Pictures', `${stem}.png`);
      await writeFile(pngPath, uint8ToDataUrl(bytes, 'image/png'), 'image/png');
      downloadBytes(bytes, `${stem}.png`, 'image/png');
      notify('PNG 내보내기 완료', `'${pngPath}'에 저장하고 다운로드했습니다.`, 'success');
    } catch (err) {
      notify('PNG 내보내기 실패', err instanceof Error ? err.message : '내보내기에 실패했습니다.', 'warning');
    }
  }, [api, fileName, getUniquePath, notify, theme, writeFile]);

  const handleExportSvg = useCallback(async () => {
    if (!api) return;
    try {
      const svg = await exportToSvg({
        elements: api.getSceneElements(),
        appState: { ...api.getAppState(), exportWithDarkMode: theme === 'dark' },
        files: api.getFiles(),
      });
      const xml = new XMLSerializer().serializeToString(svg);
      const bytes = new TextEncoder().encode(xml);
      const stem = fileName.replace(/\.excalidraw$/i, '') || 'diagram';
      downloadBytes(bytes, `${stem}.svg`, 'image/svg+xml');
      notify('SVG 다운로드', `'${stem}.svg'를 저장했습니다.`, 'success');
    } catch (err) {
      notify('SVG 내보내기 실패', err instanceof Error ? err.message : '내보내기에 실패했습니다.', 'warning');
    }
  }, [api, fileName, notify, theme]);

  const savedTimeText = useMemo(() => {
    if (!lastSavedAt) return null;
    return new Date(lastSavedAt).toLocaleTimeString('ko-KR', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
  }, [lastSavedAt]);

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 5,
          padding: '5px 8px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--surface-titlebar)',
          flexShrink: 0,
          flexWrap: 'wrap',
        }}
      >
        <button type="button" className="os-btn" style={{ height: 26, fontSize: 11.5 }} onClick={handleNew}>
          <FilePlus2 size={13} />
          <span>새 캔버스</span>
        </button>
        <button
          type="button"
          className={`os-btn ${showDrawer ? 'os-btn-primary' : ''}`}
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setShowDrawer((v) => !v)}
        >
          <FolderOpen size={13} />
          <span>VFS 열기 ({excalidrawFiles.length})</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={13} />
          <span>PC 열기</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".excalidraw,.json"
          style={{ display: 'none' }}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) {
              loadJsonScene(await f.text(), f.name, null);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          className="os-btn os-btn-primary"
          style={{ height: 26, fontSize: 11.5, background: '#4f46e5', borderColor: '#4f46e5' }}
          onClick={handleQuickSave}
          disabled={!api}
        >
          <Save size={13} />
          <span>VFS 저장</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setSaveAsOpen((v) => !v)}
          disabled={!api}
        >
          <SaveAll size={13} />
          <span>다른 이름</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => void handleExportPng()}
          disabled={!api}
          title="/Pictures에 저장 및 다운로드"
        >
          <ImageIcon size={13} />
          <span>PNG</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => void handleExportSvg()}
          disabled={!api}
        >
          <Download size={13} />
          <span>SVG</span>
        </button>

        <div
          style={{
            flex: 1,
            minWidth: 80,
            fontSize: 11.5,
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 5,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {savedTimeText ? (
            <>
              <CheckCircle2 size={12} color="#22c55e" />
              <span>
                {currentPath} · {savedTimeText}
              </span>
            </>
          ) : (
            <span>{currentPath ?? `${fileName} (미저장)`}</span>
          )}
        </div>
      </div>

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
          <span style={{ fontSize: 11.5, fontWeight: 600 }}>저장 위치</span>
          <select
            className="os-input"
            style={{ height: 26, fontSize: 11.5, width: 120 }}
            value={saveAsDir}
            onChange={(e) => setSaveAsDir(e.target.value as '/Documents' | '/Pictures' | '/Desktop')}
          >
            <option value="/Documents">/Documents</option>
            <option value="/Pictures">/Pictures</option>
            <option value="/Desktop">/Desktop</option>
          </select>
          <input
            className="os-input"
            style={{ height: 26, fontSize: 11.5, flex: 1, minWidth: 150 }}
            value={saveAsName}
            onChange={(e) => setSaveAsName(e.target.value)}
            autoFocus
          />
          <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>.excalidraw</span>
          <button type="submit" className="os-btn os-btn-primary" style={{ height: 26, fontSize: 11.5 }}>
            저장
          </button>
          <button
            type="button"
            className="os-btn"
            style={{ height: 26, padding: '0 6px' }}
            onClick={() => setSaveAsOpen(false)}
          >
            <X size={13} />
          </button>
        </form>
      )}

      <div style={{ display: 'flex', flex: 1, minHeight: 0, position: 'relative' }}>
        {showDrawer && (
          <aside
            style={{
              width: 230,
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
              <span>VFS .excalidraw</span>
              <button
                type="button"
                className="os-btn"
                style={{ height: 22, width: 22, padding: 0, justifyContent: 'center' }}
                onClick={() => setShowDrawer(false)}
              >
                <X size={12} />
              </button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 6 }}>
              {excalidrawFiles.length === 0 ? (
                <div style={{ padding: 10, fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  저장된 <code>.excalidraw</code> 파일이 없습니다.
                </div>
              ) : (
                excalidrawFiles.map((n) => (
                  <button
                    key={n.path}
                    type="button"
                    onClick={() => loadJsonScene(n.content ?? '{}', n.name, n.path)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '7px 8px',
                      borderRadius: 6,
                      border: 'none',
                      background: n.path === currentPath ? 'var(--accent-soft)' : 'transparent',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      marginBottom: 2,
                    }}
                  >
                    <div style={{ fontSize: 12, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {n.name}
                    </div>
                    <div style={{ fontSize: 10.5, color: 'var(--text-secondary)' }}>
                      {n.parentPath} · {formatBytes(n.size)}
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>
        )}

        <div style={{ flex: 1, minWidth: 0, minHeight: 0, position: 'relative' }}>
          <Excalidraw
            key={sceneKey}
            excalidrawAPI={(instance) => setApi(instance)}
            initialData={initialData ?? undefined}
            theme={theme}
            langCode="ko-KR"
            UIOptions={{
              canvasActions: {
                changeViewBackgroundColor: true,
                clearCanvas: true,
                export: false,
                loadScene: false,
                saveToActiveFile: false,
                saveAsImage: false,
                toggleTheme: false,
              },
            }}
          />
        </div>
      </div>
    </div>
  );
}
