import Editor from '@monaco-editor/react';
import {
  Columns2,
  FilePlus2,
  FolderTree,
  History,
  Play,
  RotateCcw,
  Save,
  X,
} from 'lucide-react';
import { marked } from 'marked';
import { useEffect, useMemo, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import type { WindowInstance } from '../../os/types';
import { formatBytes, getExtension, isEncryptedNode } from '../../os/vfs/pathUtils';

interface EditorTab {
  path: string;
  name: string;
  draft: string;
  dirty: boolean;
}

const CODEPAD_SESSION_KEY = 'aether-os-codepad-tabs-v1';

function loadSavedTabs(): { tabs: EditorTab[]; activePath: string | null } {
  try {
    const raw = localStorage.getItem(CODEPAD_SESSION_KEY);
    if (!raw) return { tabs: [], activePath: null };
    const parsed = JSON.parse(raw) as { tabs?: EditorTab[]; activePath?: string | null };
    if (!Array.isArray(parsed.tabs)) return { tabs: [], activePath: null };
    return { tabs: parsed.tabs, activePath: parsed.activePath ?? null };
  } catch {
    return { tabs: [], activePath: null };
  }
}

export function CodePadApp({ win }: { win: WindowInstance }) {
  const theme = useSystemStore((s) => s.theme);
  const monoFont = useSystemStore((s) => s.monoFont);
  const notify = useSystemStore((s) => s.notify);
  const recordFileVersion = useSystemStore((s) => s.recordFileVersion);
  const fileVersionsMap = useSystemStore((s) => s.fileVersions);

  const nodes = useVfsStore((s) => s.nodes);
  const getNode = useVfsStore((s) => s.getNode);
  const writeFile = useVfsStore((s) => s.writeFile);
  const createFile = useVfsStore((s) => s.createFile);

  const [tabs, setTabs] = useState<EditorTab[]>(() => loadSavedTabs().tabs);
  const [activePath, setActivePath] = useState<string | null>(() => loadSavedTabs().activePath);
  const [showSidebar, setShowSidebar] = useState(() => win.width >= 720);
  const [showPreview, setShowPreview] = useState(true);
  const [showHistory, setShowHistory] = useState(false);
  const [jsOutput, setJsOutput] = useState<string[] | null>(null);

  const monacoFontFamily = monoFont
    ? `"${monoFont}", 'SF Mono', 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace`
    : "'SF Mono', 'JetBrains Mono', ui-monospace, Menlo, Consolas, monospace";

  useEffect(() => {
    setShowSidebar(win.width >= 720);
  }, [win.width]);

  // Persist open tabs & drafts across browser refreshes
  useEffect(() => {
    try {
      localStorage.setItem(
        CODEPAD_SESSION_KEY,
        JSON.stringify({ tabs, activePath })
      );
    } catch {
      // Ignore storage quota warnings
    }
  }, [tabs, activePath]);

  const openFileIntoTab = (filePath: string) => {
    const node = getNode(filePath);
    if (!node || node.type !== 'file' || isEncryptedNode(node)) return;
    setTabs((prev) => {
      if (prev.some((t) => t.path === node.path)) return prev;
      return [
        ...prev,
        {
          path: node.path,
          name: node.name,
          draft: node.content ?? '',
          dirty: false,
        },
      ];
    });
    setActivePath(node.path);
  };

  // Initial or payload-triggered open
  useEffect(() => {
    if (win.payload?.filePath) {
      openFileIntoTab(win.payload.filePath);
    } else if (tabs.length === 0) {
      const defaultPath = '/Desktop/시작 가이드.md';
      if (getNode(defaultPath)) {
        openFileIntoTab(defaultPath);
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.payload?.filePath]);

  const activeTab = tabs.find((t) => t.path === activePath) ?? null;
  const activeExt = activeTab ? getExtension(activeTab.name) : '';
  const activeVersions = activeTab ? fileVersionsMap[activeTab.path] ?? [] : [];

  const monacoLanguage = useMemo(() => {
    switch (activeExt) {
      case 'ts':
      case 'tsx':
        return 'typescript';
      case 'js':
      case 'jsx':
      case 'mjs':
        return 'javascript';
      case 'html':
      case 'htm':
        return 'html';
      case 'css':
        return 'css';
      case 'json':
        return 'json';
      case 'sql':
        return 'sql';
      case 'py':
        return 'python';
      case 'xml':
      case 'svg':
        return 'xml';
      case 'md':
      case 'markdown':
        return 'markdown';
      default:
        return 'plaintext';
    }
  }, [activeExt]);

  const saveActiveTab = async () => {
    if (!activeTab) return;
    const prevNode = getNode(activeTab.path);
    if (prevNode?.content !== undefined && activeVersions.length === 0) {
      recordFileVersion(activeTab.path, prevNode.content);
    }
    await writeFile(activeTab.path, activeTab.draft);
    recordFileVersion(activeTab.path, activeTab.draft);
    setTabs((prev) =>
      prev.map((t) => (t.path === activeTab.path ? { ...t, dirty: false } : t))
    );
    notify('저장 및 버전 기록 완료', `'${activeTab.name}' 파일이 VFS와 히스토리에 저장되었습니다.`, 'success');
  };

  const handleRunJs = () => {
    if (!activeTab) return;
    const logs: string[] = [];
    const customConsole = {
      log: (...args: unknown[]) =>
        logs.push(
          args
            .map((a) => (typeof a === 'object' ? JSON.stringify(a, null, 2) : String(a)))
            .join(' ')
        ),
      error: (...args: unknown[]) => logs.push('[Error] ' + args.map(String).join(' ')),
      warn: (...args: unknown[]) => logs.push('[Warn] ' + args.map(String).join(' ')),
    };

    try {
      const runner = new Function('console', activeTab.draft);
      const result = runner(customConsole);
      if (result !== undefined) {
        logs.push(`↳ 반환값: ${typeof result === 'object' ? JSON.stringify(result) : String(result)}`);
      }
      if (logs.length === 0) {
        logs.push('(실행 완료 — 출력 없음)');
      }
    } catch (err) {
      logs.push(`실행 오류: ${(err as Error).message}`);
    }
    setJsOutput(logs);
  };

  const editableFiles = useMemo(
    () =>
      Object.values(nodes)
        .filter(
          (n) =>
            n.type === 'file' &&
            !n.path.startsWith('/Trash/') &&
            !isEncryptedNode(n) &&
            !n.mimeType.startsWith('image/') &&
            !n.mimeType.startsWith('audio/') &&
            !n.mimeType.startsWith('video/') &&
            n.mimeType !== 'application/pdf' &&
            !n.name.toLowerCase().endsWith('.hwp') &&
            !n.name.toLowerCase().endsWith('.hwpx') &&
            !n.name.toLowerCase().endsWith('.docx') &&
            !n.name.toLowerCase().endsWith('.xlsx') &&
            !n.name.toLowerCase().endsWith('.pptx') &&
            !n.name.toLowerCase().endsWith('.swf') &&
            !n.name.toLowerCase().endsWith('.excalidraw') &&
            !n.name.toLowerCase().endsWith('.bnote') &&
            !n.name.toLowerCase().endsWith('.db') &&
            !n.name.toLowerCase().endsWith('.sqlite') &&
            !n.name.toLowerCase().endsWith('.sqlite3') &&
            !n.name.endsWith('.zip')
        )
        .sort((a, b) => a.path.localeCompare(b.path, 'ko')),
    [nodes]
  );

  const renderedMarkdownHtml = useMemo(() => {
    if (!activeTab || !['md', 'markdown'].includes(activeExt)) return '';
    return String(marked.parse(activeTab.draft));
  }, [activeTab, activeExt]);

  const supportsPreview = ['md', 'markdown', 'html', 'htm'].includes(activeExt);
  const isRunnableJs = ['js', 'mjs'].includes(activeExt);

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's') {
          e.preventDefault();
          void saveActiveTab();
        }
      }}
    >
      {/* Toolbar */}
      <div className="app-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className={`os-btn ${showSidebar ? 'os-btn-primary' : ''}`}
            onClick={() => setShowSidebar(!showSidebar)}
            title="파일 목록 사이드바"
          >
            <FolderTree size={13.5} />
          </button>
          <button
            type="button"
            className="os-btn"
            onClick={async () => {
              const created = await createFile(
                '/Documents',
                '새 노트.md',
                '# 새 마크다운 문서\n\n여기에 자유롭게 작성하세요.\n'
              );
              openFileIntoTab(created.path);
            }}
          >
            <FilePlus2 size={13.5} />
            <span>새 문서</span>
          </button>
          <button
            type="button"
            className="os-btn os-btn-primary"
            disabled={!activeTab}
            onClick={() => void saveActiveTab()}
          >
            <Save size={13.5} />
            <span>저장 (⌘S)</span>
          </button>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {isRunnableJs && (
            <button
              type="button"
              className="os-btn"
              onClick={handleRunJs}
              style={{ color: '#34d399', borderColor: 'rgba(52,211,153,0.35)' }}
            >
              <Play size={13} />
              <span>JS 실행</span>
            </button>
          )}
          {supportsPreview && (
            <button
              type="button"
              className={`os-btn ${showPreview ? 'os-btn-primary' : ''}`}
              onClick={() => setShowPreview(!showPreview)}
            >
              <Columns2 size={13.5} />
              <span>실시간 프리뷰</span>
            </button>
          )}
          {activeTab && (
            <button
              type="button"
              className={`os-btn ${showHistory ? 'os-btn-primary' : ''}`}
              onClick={() => setShowHistory(!showHistory)}
              title="문서 저장 버전 히스토리"
            >
              <History size={13.5} />
              <span>히스토리 ({activeVersions.length})</span>
            </button>
          )}
        </div>
      </div>

      <div className="app-split">
        {/* VFS Quick File Tree */}
        {showSidebar && (
          <aside className="app-sidebar" style={{ width: 190, minWidth: 170 }}>
            <div className="sidebar-section-label">문서 및 코드 파일</div>
            {editableFiles.map((file) => (
              <button
                key={file.path}
                type="button"
                className={`sidebar-nav-btn ${activePath === file.path ? 'is-active' : ''}`}
                onClick={() => openFileIntoTab(file.path)}
                title={file.path}
              >
                <span
                  style={{
                    overflow: 'hidden',
                    textOverflow: 'ellipsis',
                    whiteSpace: 'nowrap',
                  }}
                >
                  {file.name}
                </span>
              </button>
            ))}
          </aside>
        )}

        {/* Editor Area */}
        <div style={{ flex: 1, display: 'flex', flexDirection: 'column', minWidth: 0 }}>
          {/* Tabs Bar */}
          {tabs.length > 0 && (
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 2,
                padding: '4px 8px 0',
                borderBottom: '1px solid var(--border-subtle)',
                background: 'var(--surface-panel)',
                overflowX: 'auto',
              }}
            >
              {tabs.map((tab) => {
                const isAct = tab.path === activePath;
                return (
                  <div
                    key={tab.path}
                    onClick={() => setActivePath(tab.path)}
                    style={{
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: 7,
                      padding: '6px 10px',
                      borderRadius: '7px 7px 0 0',
                      fontSize: 12,
                      fontWeight: isAct ? 600 : 500,
                      background: isAct ? 'var(--surface-window)' : 'transparent',
                      border: isAct
                        ? '1px solid var(--border-subtle)'
                        : '1px solid transparent',
                      borderBottom: 'none',
                      cursor: 'pointer',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    <span>
                      {tab.name}
                      {tab.dirty ? ' •' : ''}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        const next = tabs.filter((t) => t.path !== tab.path);
                        setTabs(next);
                        if (activePath === tab.path) {
                          setActivePath(next[next.length - 1]?.path ?? null);
                        }
                      }}
                      style={{
                        border: 'none',
                        background: 'transparent',
                        color: 'var(--text-muted)',
                        cursor: 'pointer',
                        padding: 0,
                        display: 'flex',
                      }}
                    >
                      <X size={12} />
                    </button>
                  </div>
                );
              })}
            </div>
          )}

          {/* Monaco Editor (VS Code) + Split Preview + Version History */}
          {activeTab ? (
            <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
              <div style={{ flex: 1, minWidth: 0, overflow: 'hidden' }}>
                <Editor
                  height="100%"
                  path={activeTab.path}
                  language={monacoLanguage}
                  theme={theme === 'dark' ? 'vs-dark' : 'light'}
                  value={activeTab.draft}
                  options={{
                    fontSize: 13.5,
                    fontFamily: monacoFontFamily,
                    minimap: { enabled: true },
                    wordWrap: 'on',
                    automaticLayout: true,
                    smoothScrolling: true,
                    tabSize: 2,
                    padding: { top: 10, bottom: 10 },
                    scrollBeyondLastLine: false,
                  }}
                  onChange={(val) => {
                    const nextVal = val ?? '';
                    setTabs((prev) =>
                      prev.map((t) =>
                        t.path === activeTab.path ? { ...t, draft: nextVal, dirty: true } : t
                      )
                    );
                  }}
                />
              </div>

              {supportsPreview && showPreview && (
                <div
                  style={{
                    flex: 1,
                    minWidth: 0,
                    borderLeft: '1px solid var(--border-subtle)',
                    overflow: 'auto',
                    background: 'var(--surface-window)',
                  }}
                >
                  {['html', 'htm'].includes(activeExt) ? (
                    <iframe
                      title="HTML Live Preview"
                      sandbox="allow-scripts"
                      srcDoc={activeTab.draft}
                      style={{ width: '100%', height: '100%', border: 'none' }}
                    />
                  ) : (
                    <div
                      className="markdown-preview"
                      dangerouslySetInnerHTML={{ __html: renderedMarkdownHtml }}
                    />
                  )}
                </div>
              )}

              {showHistory && (
                <aside
                  style={{
                    width: 224,
                    minWidth: 210,
                    borderLeft: '1px solid var(--border-subtle)',
                    background: 'var(--surface-sidebar)',
                    padding: 12,
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 8,
                    overflowY: 'auto',
                  }}
                >
                  <div style={{ fontSize: 12, fontWeight: 700 }}>
                    버전 히스토리 (최근 10개)
                  </div>
                  {activeVersions.length === 0 ? (
                    <div style={{ fontSize: 11.5, color: 'var(--text-muted)', lineHeight: 1.5 }}>
                      아직 저장된 버전 스냅샷이 없습니다. <code>⌘S / Ctrl+S</code>로 저장할 때마다 자동 기록됩니다.
                    </div>
                  ) : (
                    activeVersions.map((ver, idx) => (
                      <div
                        key={ver.id}
                        style={{
                          padding: 9,
                          borderRadius: 8,
                          background: 'var(--surface-panel)',
                          border: '1px solid var(--border-subtle)',
                          display: 'flex',
                          flexDirection: 'column',
                          gap: 5,
                        }}
                      >
                        <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 11.5 }}>
                          <span style={{ fontWeight: 700 }}>
                            {idx === 0 ? '최신 저장본' : `버전 #${activeVersions.length - idx}`}
                          </span>
                          <span style={{ color: 'var(--text-muted)' }}>{formatBytes(ver.size)}</span>
                        </div>
                        <div style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                          {new Date(ver.savedAt).toLocaleString('ko-KR')}
                        </div>
                        <button
                          type="button"
                          className="os-btn"
                          style={{ height: 25, fontSize: 11 }}
                          onClick={() => {
                            setTabs((prev) =>
                              prev.map((t) =>
                                t.path === activeTab.path
                                  ? { ...t, draft: ver.content, dirty: true }
                                  : t
                              )
                            );
                            notify('버전 불러옴', '에디터에 이전 버전이 복원되었습니다. 저장(⌘S)을 누르면 확정됩니다.', 'info');
                          }}
                        >
                          <RotateCcw size={11.5} />
                          <span>이 버전으로 복원</span>
                        </button>
                      </div>
                    ))
                  )}
                </aside>
              )}
            </div>
          ) : (
            <div
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-muted)',
                fontSize: 13,
              }}
            >
              왼쪽 목록에서 파일을 선택하거나 [새 문서]를 눌러 편집을 시작하세요.
            </div>
          )}

          {/* JS Runner Console Drawer */}
          {jsOutput && (
            <div
              style={{
                height: 130,
                borderTop: '1px solid var(--border-subtle)',
                background: 'rgba(8, 13, 21, 0.92)',
                color: '#e2e8f0',
                fontFamily: 'var(--font-mono)',
                fontSize: 12,
                padding: '8px 12px',
                overflowY: 'auto',
              }}
            >
              <div
                style={{
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  marginBottom: 4,
                  color: '#38bdf8',
                  fontWeight: 600,
                }}
              >
                <span>JavaScript 샌드박스 콘솔 출력</span>
                <button
                  type="button"
                  onClick={() => setJsOutput(null)}
                  style={{
                    border: 'none',
                    background: 'transparent',
                    color: '#94a3b8',
                    cursor: 'pointer',
                  }}
                >
                  닫기
                </button>
              </div>
              {jsOutput.map((line, i) => (
                <div key={i} style={{ whiteSpace: 'pre-wrap', lineHeight: 1.5 }}>
                  {line}
                </div>
              ))}
            </div>
          )}

          {/* Status Footer */}
          {activeTab && (
            <div
              style={{
                height: 24,
                padding: '0 12px',
                borderTop: '1px solid var(--border-subtle)',
                background: 'var(--surface-panel)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 11,
                color: 'var(--text-secondary)',
              }}
            >
              <span>{activeTab.path}</span>
              <span>
                {activeTab.draft.length} chars · {activeExt.toUpperCase() || 'TXT'}{' '}
                {activeTab.dirty ? '(수정됨)' : '(저장됨)'}
              </span>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
