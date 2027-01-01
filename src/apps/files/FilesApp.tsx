import {
  ArrowLeft,
  ArrowUp,
  Download,
  FilePlus,
  FolderInput,
  FolderPlus,
  HardDrive,
  LayoutGrid,
  List as ListIcon,
  Lock,
  LockOpen,
  RotateCcw,
  Search,
  Trash2,
  Upload,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { VfsNodeGlyph } from '../../components/ui/OsIcons';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { VfsNode, WindowInstance } from '../../os/types';
import {
  formatBytes,
  getExtension,
  getParentPath,
  isAudioOrVideoNode,
  isDataOrPdfNode,
  isEncryptedNode,
  isDocxNode,
  isHwpNode,
  isOfficeNode,
  isPptxNode,
  isXlsxNode,
  isImageNode,
  normalizePath,
} from '../../os/vfs/pathUtils';

const SIDEBAR_PLACES = [
  { label: '바탕화면', path: '/Desktop' },
  { label: '문서', path: '/Documents' },
  { label: '사진', path: '/Pictures' },
  { label: '음악', path: '/Music' },
  { label: '다운로드', path: '/Downloads' },
  { label: '서체 (Fonts)', path: '/Fonts' },
  { label: '전체 루트 (/)', path: '/' },
  { label: '휴지통', path: '/Trash' },
];

export function FilesApp({ win }: { win: WindowInstance }) {
  const nodes = useVfsStore((s) => s.nodes);
  const listChildren = useVfsStore((s) => s.listChildren);
  const createFolder = useVfsStore((s) => s.createFolder);
  const createFile = useVfsStore((s) => s.createFile);
  const renameNode = useVfsStore((s) => s.renameNode);
  const trashNode = useVfsStore((s) => s.trashNode);
  const restoreFromTrash = useVfsStore((s) => s.restoreFromTrash);
  const emptyTrash = useVfsStore((s) => s.emptyTrash);
  const compressPathToZip = useVfsStore((s) => s.compressPathToZip);
  const extractZipNode = useVfsStore((s) => s.extractZipNode);
  const importExternalFiles = useVfsStore((s) => s.importExternalFiles);
  const mountLocalFolderPicker = useVfsStore((s) => s.mountLocalFolderPicker);
  const openNode = useVfsStore((s) => s.openNode);
  const setClipboard = useVfsStore((s) => s.setClipboard);
  const pasteClipboard = useVfsStore((s) => s.pasteClipboard);
  const clipboard = useVfsStore((s) => s.clipboard);
  const getTotalUsedBytes = useVfsStore((s) => s.getTotalUsedBytes);

  const openContextMenu = useSystemStore((s) => s.openContextMenu);
  const openCryptoPrompt = useSystemStore((s) => s.openCryptoPrompt);
  const notify = useSystemStore((s) => s.notify);
  const openApp = useWindowStore((s) => s.openApp);

  const [currentDir, setCurrentDir] = useState<string>(
    win.payload?.initialDir ? normalizePath(win.payload.initialDir) : '/Desktop'
  );
  const [history, setHistory] = useState<string[]>([currentDir]);
  const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');
  const [filter, setFilter] = useState('');
  const [selectedPath, setSelectedPath] = useState<string | null>(null);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');

  const fileInputRef = useRef<HTMLInputElement>(null);
  const dirInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (win.payload?.initialDir) {
      const next = normalizePath(win.payload.initialDir);
      setCurrentDir(next);
      setSelectedPath(null);
    }
  }, [win.payload?.initialDir]);

  void nodes;
  const children = listChildren(currentDir).filter((item) =>
    filter.trim() ? item.name.toLowerCase().includes(filter.trim().toLowerCase()) : true
  );
  const selectedNode = selectedPath ? nodes[selectedPath] : null;

  const navigateTo = (dir: string) => {
    const norm = normalizePath(dir);
    setCurrentDir(norm);
    setHistory((h) => [...h, norm]);
    setSelectedPath(null);
    setRenamingPath(null);
  };

  const goBack = () => {
    if (history.length <= 1) return;
    const prev = history[history.length - 2];
    setHistory((h) => h.slice(0, -1));
    setCurrentDir(prev);
    setSelectedPath(null);
  };

  const goUp = () => {
    const parent = getParentPath(currentDir);
    if (parent) navigateTo(parent);
  };

  const handleActivateItem = (item: VfsNode) => {
    if (item.type === 'folder') {
      navigateTo(item.path);
    } else {
      openNode(item);
    }
  };

  const commitRename = async () => {
    if (renamingPath && renameDraft.trim()) {
      const res = await renameNode(renamingPath, renameDraft.trim());
      if (res) setSelectedPath(res.path);
    }
    setRenamingPath(null);
  };

  const downloadToPc = (node: VfsNode) => {
    if (node.type !== 'file') return;
    const content = node.content ?? '';
    const a = document.createElement('a');
    if (content.startsWith('data:') || content.includes('wallpapers/')) {
      a.href = content;
    } else {
      const blob = new Blob([content], { type: node.mimeType });
      a.href = URL.createObjectURL(blob);
    }
    a.download = node.name;
    a.click();
  };

  const handleLocalMount = async () => {
    const mounted = await mountLocalFolderPicker(currentDir === '/Trash' ? '/Downloads' : currentDir);
    if (mounted) {
      navigateTo(mounted);
    } else {
      dirInputRef.current?.click();
    }
  };

  const breadcrumbParts = currentDir === '/' ? [''] : currentDir.split('/');

  return (
    <div
      tabIndex={0}
      style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0, outline: 'none' }}
      onKeyDown={(e) => {
        if ((e.target as HTMLElement).tagName === 'INPUT') return;
        const mod = e.metaKey || e.ctrlKey;
        if (e.code === 'Space' && !mod && !e.altKey && selectedPath) {
          e.preventDefault();
          useSystemStore.getState().openQuickLook(selectedPath);
        } else if (mod && e.key.toLowerCase() === 'c' && selectedPath) {
          e.preventDefault();
          setClipboard('copy', [selectedPath]);
          notify('복사됨', '선택한 항목이 클립보드에 복사되었습니다.', 'info');
        } else if (mod && e.key.toLowerCase() === 'x' && selectedPath) {
          e.preventDefault();
          setClipboard('cut', [selectedPath]);
          notify('잘라내기', '원하는 폴더에서 붙여넣기(Ctrl+V) 하세요.', 'info');
        } else if (mod && e.key.toLowerCase() === 'v' && currentDir !== '/Trash') {
          e.preventDefault();
          void pasteClipboard(currentDir);
        } else if (e.key === 'F2' && selectedNode && currentDir !== '/Trash') {
          e.preventDefault();
          setRenamingPath(selectedNode.path);
          setRenameDraft(selectedNode.name);
        } else if (e.key === 'Delete' && selectedPath) {
          e.preventDefault();
          void trashNode(selectedPath);
          setSelectedPath(null);
        }
      }}
    >
      {/* Top Explorer Toolbar */}
      <div className="app-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 5, minWidth: 0, flex: 1 }}>
          <button
            type="button"
            className="os-btn"
            disabled={history.length <= 1}
            onClick={goBack}
            title="뒤로"
            style={{ padding: '0 8px' }}
          >
            <ArrowLeft size={14} />
          </button>
          <button
            type="button"
            className="os-btn"
            disabled={currentDir === '/'}
            onClick={goUp}
            title="상위 폴더"
            style={{ padding: '0 8px' }}
          >
            <ArrowUp size={14} />
          </button>

          {/* Breadcrumbs */}
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              gap: 3,
              padding: '0 8px',
              height: 30,
              borderRadius: 6,
              background: 'var(--surface-input)',
              border: '1px solid var(--border-subtle)',
              overflowX: 'auto',
              flex: 1,
              minWidth: 120,
              fontSize: 12,
            }}
          >
            <button
              type="button"
              onClick={() => navigateTo('/')}
              style={{
                border: 'none',
                background: 'transparent',
                color: 'var(--text-secondary)',
                cursor: 'pointer',
                fontWeight: 600,
                padding: '2px 4px',
              }}
            >
              VFS
            </button>
            {breadcrumbParts.filter(Boolean).map((seg, idx, arr) => {
              const pathUpTo = '/' + arr.slice(0, idx + 1).join('/');
              return (
                <React.Fragment key={pathUpTo}>
                  <span style={{ opacity: 0.4 }}>/</span>
                  <button
                    type="button"
                    onClick={() => navigateTo(pathUpTo)}
                    style={{
                      border: 'none',
                      background: 'transparent',
                      color:
                        idx === arr.length - 1 ? 'var(--text-primary)' : 'var(--text-secondary)',
                      fontWeight: idx === arr.length - 1 ? 600 : 500,
                      cursor: 'pointer',
                      padding: '2px 4px',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {seg}
                  </button>
                </React.Fragment>
              );
            })}
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {currentDir === '/Trash' ? (
            <button
              type="button"
              className="os-btn os-btn-danger"
              disabled={children.length === 0}
              onClick={() => void emptyTrash()}
            >
              <Trash2 size={13.5} />
              <span>휴지통 비우기</span>
            </button>
          ) : (
            <>
              <button
                type="button"
                className="os-btn"
                title="새 폴더"
                onClick={async () => {
                  const created = await createFolder(currentDir, '새 폴더');
                  setSelectedPath(created.path);
                  setRenamingPath(created.path);
                  setRenameDraft(created.name);
                }}
              >
                <FolderPlus size={14} />
              </button>
              <button
                type="button"
                className="os-btn"
                title="새 문서"
                onClick={async () => {
                  const created = await createFile(currentDir, '새 문서.md', '# 새 문서\n');
                  setSelectedPath(created.path);
                  setRenamingPath(created.path);
                  setRenameDraft(created.name);
                }}
              >
                <FilePlus size={14} />
              </button>
              <button
                type="button"
                className="os-btn"
                title="내 PC 파일 업로드"
                onClick={() => fileInputRef.current?.click()}
              >
                <Upload size={14} />
              </button>
            </>
          )}

          <button
            type="button"
            className="os-btn"
            onClick={() => setViewMode(viewMode === 'grid' ? 'list' : 'grid')}
            title="보기 방식 전환"
            style={{ padding: '0 8px' }}
          >
            {viewMode === 'grid' ? <ListIcon size={14} /> : <LayoutGrid size={14} />}
          </button>

          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search
              size={13}
              style={{ position: 'absolute', left: 8, opacity: 0.5, pointerEvents: 'none' }}
            />
            <input
              className="os-input"
              placeholder="폴더 내 검색"
              value={filter}
              onChange={(e) => setFilter(e.target.value)}
              style={{ width: 128, paddingLeft: 26 }}
            />
          </div>
        </div>

        {/* Hidden Inputs for Upload & Folder Mount Fallback */}
        <input
          ref={fileInputRef}
          type="file"
          multiple
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files?.length) {
              void importExternalFiles(e.target.files, currentDir);
              e.target.value = '';
            }
          }}
        />
        <input
          ref={dirInputRef}
          type="file"
          webkitdirectory=""
          multiple
          style={{ display: 'none' }}
          onChange={(e) => {
            if (e.target.files?.length) {
              void importExternalFiles(
                e.target.files,
                currentDir === '/Trash' ? '/Downloads' : currentDir
              );
              e.target.value = '';
            }
          }}
        />
      </div>

      {/* Main Split View */}
      <div className="app-split">
        {/* Sidebar */}
        <aside className="app-sidebar" style={{ width: 176, minWidth: 164 }}>
          <div className="sidebar-section-label">즐겨찾기</div>
          {SIDEBAR_PLACES.map((place) => (
            <button
              key={place.path}
              type="button"
              className={`sidebar-nav-btn ${currentDir === place.path ? 'is-active' : ''}`}
              onClick={() => navigateTo(place.path)}
            >
              <span>{place.label}</span>
            </button>
          ))}

          <div className="sidebar-section-label" style={{ marginTop: 10 }}>
            로컬 PC 연동
          </div>
          <button
            type="button"
            className="os-btn"
            style={{ margin: '4px 6px', justifyContent: 'flex-start' }}
            onClick={() => void handleLocalMount()}
          >
            <FolderInput size={13.5} />
            <span>로컬 폴더 연결</span>
          </button>

          <div style={{ marginTop: 'auto', padding: '10px 10px 4px' }}>
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 6,
                fontSize: 11,
                color: 'var(--text-secondary)',
                marginBottom: 5,
              }}
            >
              <HardDrive size={12.5} />
              <span>IndexedDB 스토리지</span>
            </div>
            <div style={{ fontSize: 11.5, fontWeight: 600 }}>
              {formatBytes(getTotalUsedBytes())} 사용 중
            </div>
          </div>
        </aside>

        {/* File Listing */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: 14,
            minWidth: 0,
          }}
          onClick={() => setSelectedPath(null)}
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault();
            if (e.dataTransfer.files?.length && currentDir !== '/Trash') {
              void importExternalFiles(e.dataTransfer.files, currentDir);
            }
          }}
          onContextMenu={(e) => {
            if ((e.target as HTMLElement).closest('[data-vfs-item]')) return;
            e.preventDefault();
            if (currentDir === '/Trash') return;
            openContextMenu(e.clientX, e.clientY, [
              {
                id: 'mkdir',
                label: '새 폴더',
                onClick: async () => {
                  const created = await createFolder(currentDir, '새 폴더');
                  setSelectedPath(created.path);
                  setRenamingPath(created.path);
                  setRenameDraft(created.name);
                },
              },
              {
                id: 'touch',
                label: '새 텍스트 문서',
                onClick: async () => {
                  const created = await createFile(currentDir, '메모.txt', '');
                  setSelectedPath(created.path);
                  setRenamingPath(created.path);
                  setRenameDraft(created.name);
                },
              },
              {
                id: 'paste',
                label: '붙여넣기',
                disabled: !clipboard,
                dividerBefore: true,
                onClick: () => void pasteClipboard(currentDir),
              },
            ]);
          }}
        >
          {children.length === 0 ? (
            <div
              style={{
                height: '100%',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-muted)',
                fontSize: 13,
                gap: 8,
              }}
            >
              <div>폴더가 비어 있습니다</div>
              {currentDir !== '/Trash' && (
                <div style={{ fontSize: 11.5 }}>
                  내 컴퓨터의 파일을 이곳으로 드래그하여 업로드할 수 있습니다
                </div>
              )}
            </div>
          ) : viewMode === 'grid' ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fill, minmax(112px, 1fr))',
                gap: 10,
              }}
            >
              {children.map((item) => {
                const isSelected = selectedPath === item.path;
                const isRenaming = renamingPath === item.path;
                return (
                  <div
                    key={item.path}
                    data-vfs-item="true"
                    onClick={(e) => {
                      e.stopPropagation();
                      setSelectedPath(item.path);
                    }}
                    onDoubleClick={() => handleActivateItem(item)}
                    onContextMenu={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      setSelectedPath(item.path);
                      openContextMenu(
                        e.clientX,
                        e.clientY,
                        currentDir === '/Trash'
                          ? [
                              {
                                id: 'restore',
                                label: '원래 위치로 복원',
                                onClick: () => void restoreFromTrash(item.path),
                              },
                              {
                                id: 'del-perm',
                                label: '영구 삭제',
                                danger: true,
                                dividerBefore: true,
                                onClick: () => void trashNode(item.path),
                              },
                            ]
                          : [
                              {
                                id: 'open',
                                label: isEncryptedNode(item) ? '복호화 잠금 해제...' : '열기',
                                onClick: () => handleActivateItem(item),
                              },
                              {
                                id: 'quicklook',
                                label: '훑어보기 (Space)',
                                onClick: () => useSystemStore.getState().openQuickLook(item.path),
                              },
                              ...(item.type === 'file' &&
                              !isEncryptedNode(item) &&
                              (isDataOrPdfNode(item) || getExtension(item.name) === 'json')
                                ? [
                                    {
                                      id: 'open-viewer',
                                      label: '데이터 & PDF 뷰어로 열기',
                                      onClick: () =>
                                        openApp(
                                          'viewer',
                                          { filePath: item.path },
                                          `데이터 & PDF 뷰어 — ${item.name}`
                                        ),
                                    },
                                  ]
                                : []),
                              ...(item.type === 'file' &&
                              !isEncryptedNode(item) &&
                              (getExtension(item.name) === 'pdf' || item.mimeType === 'application/pdf')
                                ? [
                                    {
                                      id: 'open-hwp-pdf',
                                      label: '한글(rhwp)로 편집 가져오기',
                                      onClick: () =>
                                        openApp(
                                          'hwp',
                                          { filePath: item.path },
                                          `한글 (rhwp) — ${item.name}`
                                        ),
                                    },
                                  ]
                                : []),
                              ...(item.type === 'file' && !isEncryptedNode(item) && isImageNode(item)
                                ? [
                                    {
                                      id: 'open-whiteboard',
                                      label: '화이트보드에서 스케치 편집',
                                      onClick: () =>
                                        openApp(
                                          'whiteboard',
                                          { filePath: item.path },
                                          `화이트보드 — ${item.name}`
                                        ),
                                    },
                                  ]
                                : []),
                              {
                                id: 'rename',
                                label: '이름 바꾸기',
                                shortcut: 'F2',
                                onClick: () => {
                                  setRenamingPath(item.path);
                                  setRenameDraft(item.name);
                                },
                              },
                              {
                                id: 'copy',
                                label: '복사',
                                shortcut: 'Ctrl+C',
                                dividerBefore: true,
                                onClick: () => setClipboard('copy', [item.path]),
                              },
                              {
                                id: 'cut',
                                label: '잘라내기',
                                shortcut: 'Ctrl+X',
                                onClick: () => setClipboard('cut', [item.path]),
                              },
                              ...(item.type === 'file'
                                ? [
                                    {
                                      id: 'crypto',
                                      label: isEncryptedNode(item)
                                        ? 'AES-256 잠금 해제'
                                        : 'AES-256 암호화 잠금 (.enc)',
                                      dividerBefore: true,
                                      onClick: () =>
                                        openCryptoPrompt({
                                          mode: isEncryptedNode(item) ? 'decrypt' : 'encrypt',
                                          targetPath: item.path,
                                        }),
                                    },
                                  ]
                                : []),
                              {
                                id: 'zip',
                                label: item.name.endsWith('.zip') ? '여기에 압축 해제' : 'ZIP으로 압축',
                                dividerBefore: item.type === 'folder',
                                onClick: () =>
                                  item.name.endsWith('.zip')
                                    ? void extractZipNode(item.path)
                                    : void compressPathToZip(item.path),
                              },
                              ...(item.type === 'file'
                                ? [
                                    {
                                      id: 'download',
                                      label: '내 PC로 다운로드',
                                      onClick: () => downloadToPc(item),
                                    },
                                  ]
                                : []),
                              {
                                id: 'trash',
                                label: '휴지통으로 이동',
                                shortcut: 'Del',
                                danger: true,
                                dividerBefore: true,
                                onClick: () => void trashNode(item.path),
                              },
                            ]
                      );
                    }}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 7,
                      padding: '10px 6px',
                      borderRadius: 10,
                      background: isSelected ? 'var(--accent-soft)' : 'transparent',
                      border: isSelected
                        ? '1px solid var(--accent)'
                        : '1px solid transparent',
                      cursor: 'pointer',
                    }}
                  >
                    <VfsNodeGlyph node={item} size={44} />
                    {isRenaming ? (
                      <input
                        autoFocus
                        className="os-input"
                        style={{ width: '100%', height: 22, fontSize: 11.5, textAlign: 'center' }}
                        value={renameDraft}
                        onChange={(e) => setRenameDraft(e.target.value)}
                        onBlur={() => void commitRename()}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') void commitRename();
                          if (e.key === 'Escape') setRenamingPath(null);
                        }}
                        onClick={(e) => e.stopPropagation()}
                      />
                    ) : (
                      <span
                        style={{
                          fontSize: 12,
                          fontWeight: 500,
                          textAlign: 'center',
                          wordBreak: 'break-word',
                          lineHeight: 1.25,
                          display: '-webkit-box',
                          WebkitLineClamp: 2,
                          WebkitBoxOrient: 'vertical',
                          overflow: 'hidden',
                        }}
                      >
                        {item.name}
                      </span>
                    )}
                  </div>
                );
              })}
            </div>
          ) : (
            <table
              style={{
                width: '100%',
                borderCollapse: 'collapse',
                fontSize: 12.5,
              }}
            >
              <thead>
                <tr
                  style={{
                    textAlign: 'left',
                    color: 'var(--text-muted)',
                    borderBottom: '1px solid var(--border-subtle)',
                  }}
                >
                  <th style={{ padding: '6px 8px' }}>이름</th>
                  <th style={{ padding: '6px 8px', width: 90 }}>크기</th>
                  <th style={{ padding: '6px 8px', width: 130 }}>수정일</th>
                </tr>
              </thead>
              <tbody>
                {children.map((item) => {
                  const isSelected = selectedPath === item.path;
                  return (
                    <tr
                      key={item.path}
                      data-vfs-item="true"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedPath(item.path);
                      }}
                      onDoubleClick={() => handleActivateItem(item)}
                      style={{
                        background: isSelected ? 'var(--accent-soft)' : 'transparent',
                        cursor: 'pointer',
                      }}
                    >
                      <td style={{ padding: '7px 8px', display: 'flex', alignItems: 'center', gap: 9 }}>
                        <VfsNodeGlyph node={item} size={24} />
                        <span style={{ fontWeight: 500 }}>{item.name}</span>
                      </td>
                      <td style={{ padding: '7px 8px', color: 'var(--text-secondary)' }}>
                        {item.type === 'folder' ? '폴더' : formatBytes(item.size)}
                      </td>
                      <td style={{ padding: '7px 8px', color: 'var(--text-secondary)' }}>
                        {new Date(item.updatedAt).toLocaleTimeString('ko-KR', {
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          )}
        </div>

        {/* Right Quick Preview Inspector */}
        {selectedNode && (
          <aside
            style={{
              width: 215,
              minWidth: 200,
              borderLeft: '1px solid var(--border-subtle)',
              background: 'var(--surface-sidebar)',
              padding: 14,
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
              overflowY: 'auto',
            }}
          >
            <div
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 8,
                paddingBottom: 10,
                borderBottom: '1px solid var(--border-subtle)',
              }}
            >
              {isImageNode(selectedNode) && selectedNode.content ? (
                <img
                  src={selectedNode.content}
                  alt={selectedNode.name}
                  style={{
                    width: '100%',
                    height: 112,
                    objectFit: 'cover',
                    borderRadius: 9,
                    border: '1px solid var(--border-subtle)',
                  }}
                />
              ) : (
                <VfsNodeGlyph node={selectedNode} size={56} />
              )}
              <div
                style={{
                  fontWeight: 700,
                  fontSize: 13,
                  textAlign: 'center',
                  wordBreak: 'break-word',
                }}
              >
                {selectedNode.name}
              </div>
              <div style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
                {selectedNode.type === 'folder' ? '디렉터리' : formatBytes(selectedNode.size)}
              </div>
            </div>

            {isAudioOrVideoNode(selectedNode) && selectedNode.content && (
              <audio
                controls
                src={selectedNode.content}
                style={{ width: '100%', height: 32 }}
              />
            )}

            {isEncryptedNode(selectedNode) && (
              <div
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: 'rgba(251, 191, 36, 0.12)',
                  border: '1px solid rgba(251, 191, 36, 0.32)',
                  fontSize: 11.5,
                  color: '#fbbf24',
                  lineHeight: 1.5,
                }}
              >
                <strong>AES-256-GCM 보호됨</strong>
                <br />
                비밀번호를 입력해야 내용을 열람하거나 복원할 수 있습니다.
              </div>
            )}

            {isHwpNode(selectedNode) && (
              <div
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: 'rgba(37, 99, 235, 0.14)',
                  border: '1px solid rgba(59, 130, 246, 0.35)',
                  fontSize: 11.5,
                  color: '#93c5fd',
                  lineHeight: 1.5,
                }}
              >
                <strong>한글 문서 (rhwp-studio)</strong>
                <br />
                Rust + WebAssembly 한글 편집기에서 열람·편집·PDF/HWPX 내보내기가 가능합니다.
              </div>
            )}

            {isOfficeNode(selectedNode) && (
              <div
                style={{
                  padding: 10,
                  borderRadius: 8,
                  background: isDocxNode(selectedNode)
                    ? 'rgba(30, 64, 175, 0.16)'
                    : isXlsxNode(selectedNode)
                      ? 'rgba(22, 101, 52, 0.16)'
                      : 'rgba(154, 52, 18, 0.16)',
                  border: `1px solid ${
                    isDocxNode(selectedNode)
                      ? 'rgba(96, 165, 250, 0.35)'
                      : isXlsxNode(selectedNode)
                        ? 'rgba(74, 222, 128, 0.35)'
                        : 'rgba(251, 146, 60, 0.35)'
                  }`,
                  fontSize: 11.5,
                  color: isDocxNode(selectedNode)
                    ? '#bfdbfe'
                    : isXlsxNode(selectedNode)
                      ? '#bbf7d0'
                      : '#fed7aa',
                  lineHeight: 1.5,
                }}
              >
                <strong>
                  {isDocxNode(selectedNode)
                    ? '워드 문서 (DOCX)'
                    : isXlsxNode(selectedNode)
                      ? '엑셀 통합 문서 (XLSX)'
                      : isPptxNode(selectedNode)
                        ? '파워포인트 프레젠테이션 (PPTX)'
                        : '오피스 문서'}
                </strong>
                <br />
                BetterOffice Rust + WebAssembly 편집기에서 열람·편집·저장이 가능합니다.
              </div>
            )}

            {selectedNode.type === 'file' &&
              !isEncryptedNode(selectedNode) &&
              !isHwpNode(selectedNode) &&
              !isOfficeNode(selectedNode) &&
              !isImageNode(selectedNode) &&
              !isAudioOrVideoNode(selectedNode) &&
              selectedNode.mimeType !== 'application/pdf' &&
              !selectedNode.name.endsWith('.zip') && (
                <pre
                  style={{
                    margin: 0,
                    padding: 8,
                    borderRadius: 7,
                    background: 'var(--surface-input)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 11,
                    fontFamily: 'var(--font-mono)',
                    maxHeight: 130,
                    overflow: 'hidden',
                    whiteSpace: 'pre-wrap',
                    color: 'var(--text-secondary)',
                  }}
                >
                  {(selectedNode.content ?? '').slice(0, 220) || '(빈 파일)'}
                </pre>
              )}

            <div style={{ display: 'flex', flexDirection: 'column', gap: 6, marginTop: 'auto' }}>
              {currentDir === '/Trash' ? (
                <button
                  type="button"
                  className="os-btn os-btn-primary"
                  onClick={() => void restoreFromTrash(selectedNode.path)}
                >
                  <RotateCcw size={13} />
                  <span>복원하기</span>
                </button>
              ) : (
                <>
                  <button
                    type="button"
                    className="os-btn os-btn-primary"
                    onClick={() => handleActivateItem(selectedNode)}
                  >
                    {isEncryptedNode(selectedNode) ? (
                      <>
                        <LockOpen size={13} />
                        <span>잠금 해제</span>
                      </>
                    ) : (
                      <span>열기</span>
                    )}
                  </button>
                  {selectedNode.type === 'file' && !isEncryptedNode(selectedNode) && (
                    <button
                      type="button"
                      className="os-btn"
                      onClick={() =>
                        openCryptoPrompt({ mode: 'encrypt', targetPath: selectedNode.path })
                      }
                    >
                      <Lock size={13} />
                      <span>AES 암호화 잠금</span>
                    </button>
                  )}
                  {selectedNode.type === 'file' && (
                    <button
                      type="button"
                      className="os-btn"
                      onClick={() => downloadToPc(selectedNode)}
                    >
                      <Download size={13} />
                      <span>PC로 다운로드</span>
                    </button>
                  )}
                </>
              )}
            </div>
          </aside>
        )}
      </div>
    </div>
  );
}
