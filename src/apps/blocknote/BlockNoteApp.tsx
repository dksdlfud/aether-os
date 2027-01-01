import type { PartialBlock } from '@blocknote/core';
import { ko } from '@blocknote/core/locales';
import { BlockNoteView } from '@blocknote/mantine';
import '@blocknote/mantine/style.css';
import { useCreateBlockNote } from '@blocknote/react';
import {
  CheckCircle2,
  Download,
  FilePlus2,
  FolderOpen,
  Save,
  SaveAll,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { listInstalledFonts } from '../../os/fonts/fontManager';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsFiles } from '../../os/store/useVfsSelectors';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { VfsNode, WindowInstance } from '../../os/types';
import {
  formatBytes,
  getBaseName,
  getExtension,
  isEncryptedNode,
  joinPath,
} from '../../os/vfs/pathUtils';
import { downloadBytes } from '../office/officeUtils';

const BNOTE_MIME = 'application/vnd.aether.blocknote+json';

const isBnoteFile = (n: VfsNode) =>
  n.type === 'file' &&
  !n.path.startsWith('/Trash/') &&
  !isEncryptedNode(n) &&
  getExtension(n.name) === 'bnote';

const DEFAULT_BLOCKS: PartialBlock[] = [
  {
    type: 'heading',
    props: { level: 1 },
    content: '제목 없는 페이지',
  },
  {
    type: 'paragraph',
    content: '/ 를 입력해 제목, 체크리스트, 표, 코드 블록, 콜아웃을 추가해 보세요.',
  },
];

export default function BlockNoteApp({ win }: { win: WindowInstance }) {
  const theme = useSystemStore((s) => s.theme);
  const notify = useSystemStore((s) => s.notify);
  const fontsVersion = useVfsStore((s) => s.fontsVersion);
  const getNode = useVfsStore((s) => s.getNode);
  const writeFile = useVfsStore((s) => s.writeFile);
  const getUniquePath = useVfsStore((s) => s.getUniquePath);
  const updateWindowTitle = useWindowStore((s) => s.updateWindowTitle);

  const editor = useCreateBlockNote({
    dictionary: ko,
    initialContent: DEFAULT_BLOCKS,
  });

  const loadedPathRef = useRef<string | null | undefined>(undefined);
  const [currentPath, setCurrentPath] = useState<string | null>(null);
  const [fileName, setFileName] = useState('새 페이지.bnote');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [showSidebar, setShowSidebar] = useState(true);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsDir, setSaveAsDir] = useState<'/Documents' | '/Desktop'>('/Documents');
  const [saveAsName, setSaveAsName] = useState('새 페이지');
  const [docFont, setDocFont] = useState('');

  const installedFonts = useMemo(() => {
    void fontsVersion;
    return listInstalledFonts(useVfsStore.getState().nodes);
  }, [fontsVersion]);

  const noteFiles = useVfsFiles(isBnoteFile);

  const loadBlocks = useCallback(
    (raw: string, name: string, path: string | null) => {
      try {
        const parsed = JSON.parse(raw) as PartialBlock[];
        if (!Array.isArray(parsed) || parsed.length === 0) {
          throw new Error('유효한 BlockNote 문서가 아닙니다.');
        }
        editor.replaceBlocks(editor.document, parsed);
        setCurrentPath(path);
        setFileName(name);
        setSaveAsName(name.replace(/\.bnote$/i, '') || '새 페이지');
        setSaveAsOpen(false);
        updateWindowTitle(win.id, `BlockNote — ${name}`);
      } catch (err) {
        notify('열기 실패', err instanceof Error ? err.message : '문서를 열 수 없습니다.', 'warning');
      }
    },
    [editor, notify, updateWindowTitle, win.id]
  );

  useEffect(() => {
    const reqPath = win.payload?.filePath ?? null;
    if (loadedPathRef.current === reqPath) return;
    loadedPathRef.current = reqPath;
    if (reqPath) {
      const node = getNode(reqPath);
      if (node && node.type === 'file' && node.content) {
        loadBlocks(node.content, node.name, node.path);
        return;
      }
    }
    updateWindowTitle(win.id, `BlockNote — ${fileName}`);
  }, [fileName, getNode, loadBlocks, updateWindowTitle, win.id, win.payload?.filePath]);

  const handleNew = useCallback(() => {
    editor.replaceBlocks(editor.document, DEFAULT_BLOCKS);
    setCurrentPath(null);
    setFileName('새 페이지.bnote');
    setSaveAsName('새 페이지');
    setLastSavedAt(null);
    setSaveAsOpen(false);
    updateWindowTitle(win.id, 'BlockNote — 새 페이지.bnote');
  }, [editor, updateWindowTitle, win.id]);

  const saveToPath = useCallback(
    async (targetPath: string) => {
      try {
        const json = JSON.stringify(editor.document, null, 2);
        await writeFile(targetPath, json, BNOTE_MIME);
        const savedName = getBaseName(targetPath);
        setCurrentPath(targetPath);
        setFileName(savedName);
        setLastSavedAt(Date.now());
        setSaveAsOpen(false);
        updateWindowTitle(win.id, `BlockNote — ${savedName}`);
        notify('저장 완료', `'${targetPath}'에 저장했습니다.`, 'success');
      } catch (err) {
        notify('저장 실패', err instanceof Error ? err.message : '저장 중 오류가 발생했습니다.', 'warning');
      }
    },
    [editor, notify, updateWindowTitle, win.id, writeFile]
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
          .replace(/\.bnote$/i, '') || '새 페이지';
      const desired = joinPath(saveAsDir, `${stem}.bnote`);
      const target = getNode(desired) ? getUniquePath(saveAsDir, `${stem}.bnote`) : desired;
      void saveToPath(target);
    },
    [getNode, getUniquePath, saveAsDir, saveAsName, saveToPath]
  );

  const handleExportMarkdown = useCallback(async () => {
    try {
      const md = await editor.blocksToMarkdownLossy(editor.document);
      const stem = fileName.replace(/\.bnote$/i, '') || 'page';
      downloadBytes(new TextEncoder().encode(md), `${stem}.md`, 'text/markdown');
      notify('Markdown 내보내기', `'${stem}.md'를 다운로드했습니다.`, 'success');
    } catch (err) {
      notify('내보내기 실패', err instanceof Error ? err.message : 'Markdown 변환에 실패했습니다.', 'warning');
    }
  }, [editor, fileName, notify]);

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
        <button
          type="button"
          className={`os-btn ${showSidebar ? 'os-btn-primary' : ''}`}
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setShowSidebar((v) => !v)}
        >
          <FolderOpen size={13} />
          <span>페이지 ({noteFiles.length})</span>
        </button>
        <button type="button" className="os-btn" style={{ height: 26, fontSize: 11.5 }} onClick={handleNew}>
          <FilePlus2 size={13} />
          <span>새 페이지</span>
        </button>
        <button
          type="button"
          className="os-btn os-btn-primary"
          style={{ height: 26, fontSize: 11.5, background: '#334155', borderColor: '#334155' }}
          onClick={handleQuickSave}
        >
          <Save size={13} />
          <span>VFS 저장</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setSaveAsOpen((v) => !v)}
        >
          <SaveAll size={13} />
          <span>다른 이름</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => void handleExportMarkdown()}
        >
          <Download size={13} />
          <span>MD</span>
        </button>

        {installedFonts.length > 0 && (
          <select
            className="os-input"
            aria-label="문서 서체 선택"
            style={{ height: 26, fontSize: 11.5, padding: '0 8px' }}
            value={docFont}
            onChange={(e) => setDocFont(e.target.value)}
          >
            <option value="">기본 서체</option>
            {installedFonts.map((f) => (
              <option key={f.path} value={f.family}>
                {f.family}
              </option>
            ))}
          </select>
        )}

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
            onChange={(e) => setSaveAsDir(e.target.value as '/Documents' | '/Desktop')}
          >
            <option value="/Documents">/Documents</option>
            <option value="/Desktop">/Desktop</option>
          </select>
          <input
            className="os-input"
            style={{ height: 26, fontSize: 11.5, flex: 1, minWidth: 150 }}
            value={saveAsName}
            onChange={(e) => setSaveAsName(e.target.value)}
            autoFocus
          />
          <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>.bnote</span>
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

      <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {showSidebar && (
          <aside
            style={{
              width: 210,
              flexShrink: 0,
              borderRight: '1px solid var(--border-subtle)',
              background: 'var(--surface-sidebar)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '8px 10px',
                borderBottom: '1px solid var(--border-subtle)',
                fontSize: 11.5,
                fontWeight: 600,
                color: 'var(--text-secondary)',
              }}
            >
              내 위키 페이지
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 6 }}>
              {noteFiles.length === 0 ? (
                <div style={{ padding: 10, fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  저장된 <code>.bnote</code> 페이지가 없습니다.
                </div>
              ) : (
                noteFiles.map((n) => (
                  <button
                    key={n.path}
                    type="button"
                    onClick={() => loadBlocks(n.content ?? '[]', n.name, n.path)}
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
                      {n.name.replace(/\.bnote$/i, '')}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                      {n.parentPath} · {formatBytes(n.size)}
                    </div>
                  </button>
                ))
              )}
            </div>
          </aside>
        )}

        <div
          style={{
            flex: 1,
            minWidth: 0,
            overflowY: 'auto',
            padding: '24px 36px',
            background: theme === 'dark' ? '#1f1f1f' : '#ffffff',
          }}
        >
          <div
            style={
              {
                maxWidth: 820,
                margin: '0 auto',
                fontFamily: docFont ? `"${docFont}", var(--font-sans)` : 'var(--font-sans)',
                '--bn-font-family': docFont ? `"${docFont}", var(--font-sans)` : 'var(--font-sans)',
              } as React.CSSProperties
            }
          >
            <BlockNoteView editor={editor} theme={theme} />
          </div>
        </div>
      </div>
    </div>
  );
}
