import { UploadCloud } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { VfsNode } from '../../os/types';
import { VfsNodeGlyph } from '../ui/OsIcons';

interface MarqueeRect {
  x1: number;
  y1: number;
  x2: number;
  y2: number;
}

export function DesktopCanvas() {
  const nodes = useVfsStore((s) => s.nodes);
  const listChildren = useVfsStore((s) => s.listChildren);
  const createFolder = useVfsStore((s) => s.createFolder);
  const createFile = useVfsStore((s) => s.createFile);
  const renameNode = useVfsStore((s) => s.renameNode);
  const trashNode = useVfsStore((s) => s.trashNode);
  const compressPathToZip = useVfsStore((s) => s.compressPathToZip);
  const openNode = useVfsStore((s) => s.openNode);
  const setClipboard = useVfsStore((s) => s.setClipboard);
  const pasteClipboard = useVfsStore((s) => s.pasteClipboard);
  const clipboard = useVfsStore((s) => s.clipboard);
  const importExternalFiles = useVfsStore((s) => s.importExternalFiles);

  const openApp = useWindowStore((s) => s.openApp);
  const openContextMenu = useSystemStore((s) => s.openContextMenu);
  const closeAllPopovers = useSystemStore((s) => s.closeAllPopovers);

  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
  const [isExternalDrag, setIsExternalDrag] = useState(false);

  const iconRefs = useRef<Record<string, HTMLDivElement | null>>({});

  // Subscribe to nodes so desktop icons re-render immediately on VFS change
  void nodes;
  const desktopItems = listChildren('/Desktop');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (
        document.activeElement &&
        ['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)
      ) {
        return;
      }
      if (e.key === 'F2' && selectedPaths.length === 1) {
        const node = useVfsStore.getState().getNode(selectedPaths[0]);
        if (node) {
          setRenamingPath(node.path);
          setRenameDraft(node.name);
        }
      } else if (e.key === 'Delete' && selectedPaths.length > 0) {
        selectedPaths.forEach((p) => {
          void trashNode(p);
        });
        setSelectedPaths([]);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [selectedPaths, trashNode]);

  const commitRename = async () => {
    if (renamingPath && renameDraft.trim()) {
      const updated = await renameNode(renamingPath, renameDraft.trim());
      if (updated) setSelectedPaths([updated.path]);
    }
    setRenamingPath(null);
  };

  const handleCanvasMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    if ((e.target as HTMLElement).closest('.desktop-icon-item')) return;
    closeAllPopovers();
    setSelectedPaths([]);
    if (renamingPath) void commitRename();

    const startX = e.clientX;
    const startY = e.clientY;

    const onMove = (ev: MouseEvent) => {
      const rect: MarqueeRect = {
        x1: Math.min(startX, ev.clientX),
        y1: Math.min(startY, ev.clientY),
        x2: Math.max(startX, ev.clientX),
        y2: Math.max(startY, ev.clientY),
      };
      setMarquee(rect);

      const hits: string[] = [];
      for (const [path, el] of Object.entries(iconRefs.current)) {
        if (!el) continue;
        const r = el.getBoundingClientRect();
        const overlaps =
          r.left < rect.x2 && r.right > rect.x1 && r.top < rect.y2 && r.bottom > rect.y1;
        if (overlaps) hits.push(path);
      }
      setSelectedPaths(hits);
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setMarquee(null);
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleDesktopContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if ((e.target as HTMLElement).closest('.desktop-icon-item')) return;

    openContextMenu(e.clientX, e.clientY, [
      {
        id: 'new-folder',
        label: '새 폴더 만들기',
        onClick: async () => {
          const created = await createFolder('/Desktop', '새 폴더');
          setSelectedPaths([created.path]);
          setRenamingPath(created.path);
          setRenameDraft(created.name);
        },
      },
      {
        id: 'new-md',
        label: '새 마크다운 문서',
        onClick: async () => {
          const created = await createFile('/Desktop', '새 문서.md', '# 새 문서\n\n내용을 입력하세요.\n');
          setSelectedPaths([created.path]);
          openNode(created);
        },
      },
      {
        id: 'paste',
        label: '붙여넣기',
        shortcut: 'Ctrl+V',
        disabled: !clipboard,
        onClick: () => {
          void pasteClipboard('/Desktop');
        },
      },
      {
        id: 'open-terminal',
        label: '여기서 터미널 열기',
        dividerBefore: true,
        onClick: () => {
          openApp('terminal', { initialDir: '/Desktop' });
        },
      },
      {
        id: 'open-files',
        label: '파일 탐색기에서 열기',
        onClick: () => {
          openApp('files', { initialDir: '/Desktop' });
        },
      },
      {
        id: 'change-wallpaper',
        label: '배경화면 및 테마 설정...',
        dividerBefore: true,
        onClick: () => {
          openApp('settings');
        },
      },
    ]);
  };

  const handleItemContextMenu = (e: React.MouseEvent, item: VfsNode) => {
    e.preventDefault();
    e.stopPropagation();
    if (!selectedPaths.includes(item.path)) {
      setSelectedPaths([item.path]);
    }

    openContextMenu(e.clientX, e.clientY, [
      {
        id: 'open',
        label: '열기',
        onClick: () => openNode(item),
      },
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
        dividerBefore: true,
        onClick: () => setClipboard('copy', [item.path]),
      },
      {
        id: 'cut',
        label: '잘라내기',
        onClick: () => setClipboard('cut', [item.path]),
      },
      {
        id: 'zip',
        label: 'ZIP으로 압축',
        dividerBefore: true,
        onClick: () => {
          void compressPathToZip(item.path);
        },
      },
      {
        id: 'trash',
        label: '휴지통으로 이동',
        shortcut: 'Del',
        danger: true,
        dividerBefore: true,
        onClick: () => {
          void trashNode(item.path);
          setSelectedPaths((prev) => prev.filter((p) => p !== item.path));
        },
      },
    ]);
  };

  const handleDrop = async (e: React.DragEvent) => {
    e.preventDefault();
    setIsExternalDrag(false);
    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      await importExternalFiles(e.dataTransfer.files, '/Desktop');
    }
  };

  return (
    <main
      id="desktop-canvas"
      className="desktop-canvas"
      onMouseDown={handleCanvasMouseDown}
      onContextMenu={handleDesktopContextMenu}
      onDragOver={(e) => {
        e.preventDefault();
        if (e.dataTransfer.types.includes('Files')) {
          setIsExternalDrag(true);
        }
      }}
      onDragLeave={(e) => {
        if (e.currentTarget === e.target) setIsExternalDrag(false);
      }}
      onDrop={handleDrop}
    >
      <div className="desktop-icons-grid">
        {desktopItems.map((item) => {
          const isSelected = selectedPaths.includes(item.path);
          const isRenaming = renamingPath === item.path;
          return (
            <div
              key={item.path}
              ref={(el) => {
                iconRefs.current[item.path] = el;
              }}
              id={`desktop-icon-${item.name}`}
              className={`desktop-icon-item ${isSelected ? 'is-selected' : ''}`}
              onClick={(e) => {
                e.stopPropagation();
                closeAllPopovers();
                if (e.metaKey || e.ctrlKey) {
                  setSelectedPaths((prev) =>
                    prev.includes(item.path)
                      ? prev.filter((p) => p !== item.path)
                      : [...prev, item.path]
                  );
                } else {
                  setSelectedPaths([item.path]);
                }
              }}
              onDoubleClick={() => openNode(item)}
              onContextMenu={(e) => handleItemContextMenu(e, item)}
            >
              <VfsNodeGlyph node={item} size={46} />
              {isRenaming ? (
                <input
                  autoFocus
                  className="desktop-rename-input"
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
                <span className="desktop-icon-label">{item.name}</span>
              )}
            </div>
          );
        })}
      </div>

      {marquee && (
        <div
          className="selection-marquee"
          style={{
            left: marquee.x1,
            top: marquee.y1,
            width: marquee.x2 - marquee.x1,
            height: marquee.y2 - marquee.y1,
          }}
        />
      )}

      {isExternalDrag && (
        <div className="dropzone-banner">
          <UploadCloud size={42} color="#38bdf8" />
          <div style={{ fontSize: 16, fontWeight: 600 }}>바탕화면에 파일 놓기</div>
          <div style={{ fontSize: 12.5, opacity: 0.78 }}>
            내 컴퓨터의 파일을 AetherOS 가상 파일 시스템(/Desktop)에 즉시 저장합니다
          </div>
        </div>
      )}
    </main>
  );
}
