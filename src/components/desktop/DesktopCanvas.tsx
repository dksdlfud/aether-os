import { UploadCloud } from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { VfsNode } from '../../os/types';
import {
  getExtension,
  isDataOrPdfNode,
  isEncryptedNode,
  isImageNode,
} from '../../os/vfs/pathUtils';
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
  const updateDesktopPos = useVfsStore((s) => s.updateDesktopPos);
  const resetDesktopPositions = useVfsStore((s) => s.resetDesktopPositions);

  const openApp = useWindowStore((s) => s.openApp);
  const activeWindowId = useWindowStore((s) => s.activeWindowId);

  const openContextMenu = useSystemStore((s) => s.openContextMenu);
  const closeAllPopovers = useSystemStore((s) => s.closeAllPopovers);
  const openCryptoPrompt = useSystemStore((s) => s.openCryptoPrompt);
  const widgets = useSystemStore((s) => s.widgets);
  const updateWidgets = useSystemStore((s) => s.updateWidgets);
  const notify = useSystemStore((s) => s.notify);

  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
  const [isExternalDrag, setIsExternalDrag] = useState(false);
  const [liveDragPos, setLiveDragPos] = useState<Record<string, { x: number; y: number }>>({});

  const iconRefs = useRef<Record<string, HTMLDivElement | null>>({});

  void nodes;
  const desktopItems = listChildren('/Desktop');

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const activeEl = document.activeElement as HTMLElement | null;
      if (
        activeEl &&
        (['INPUT', 'TEXTAREA', 'SELECT'].includes(activeEl.tagName) ||
          activeEl.isContentEditable ||
          Boolean(activeEl.closest('.cm-editor')))
      ) {
        return;
      }
      // Only handle desktop file shortcuts when no window is actively focused over the desktop
      if (activeWindowId !== null) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && e.key.toLowerCase() === 'a') {
        e.preventDefault();
        setSelectedPaths(useVfsStore.getState().listChildren('/Desktop').map((n) => n.path));
      } else if (mod && e.key.toLowerCase() === 'c' && selectedPaths.length > 0) {
        e.preventDefault();
        setClipboard('copy', selectedPaths);
        notify('복사됨', `${selectedPaths.length}개 항목이 클립보드에 복사되었습니다.`, 'info');
      } else if (mod && e.key.toLowerCase() === 'x' && selectedPaths.length > 0) {
        e.preventDefault();
        setClipboard('cut', selectedPaths);
        notify('잘라내기', `${selectedPaths.length}개 항목을 이동할 준비가 되었습니다.`, 'info');
      } else if (mod && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        void pasteClipboard('/Desktop');
      } else if (e.key === 'F2' && selectedPaths.length === 1) {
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
  }, [activeWindowId, notify, pasteClipboard, selectedPaths, setClipboard, trashNode]);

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
    useWindowStore.setState({ activeWindowId: null });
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

  const handleIconMouseDown = (e: React.MouseEvent<HTMLDivElement>, item: VfsNode) => {
    if (e.button !== 0 || renamingPath === item.path) return;
    e.stopPropagation();
    closeAllPopovers();
    useWindowStore.setState({ activeWindowId: null });

    const el = iconRefs.current[item.path];
    if (!el) return;
    const canvasEl = document.getElementById('desktop-canvas');
    const canvasRect = canvasEl?.getBoundingClientRect() ?? { left: 0, top: 34, width: window.innerWidth, height: window.innerHeight - 34 };
    const itemRect = el.getBoundingClientRect();

    const startX = e.clientX;
    const startY = e.clientY;
    const baseLeft = item.desktopPos?.x ?? itemRect.left - canvasRect.left;
    const baseTop = item.desktopPos?.y ?? itemRect.top - canvasRect.top;
    let moved = false;
    let finalPos = { x: baseLeft, y: baseTop };

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true;
      const nx = Math.max(8, Math.min(canvasRect.width - 106, Math.round(baseLeft + dx)));
      const ny = Math.max(8, Math.min(canvasRect.height - 150, Math.round(baseTop + dy)));
      finalPos = { x: nx, y: ny };
      setLiveDragPos((prev) => ({ ...prev, [item.path]: finalPos }));
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      if (moved) {
        setLiveDragPos((prev) => {
          const next = { ...prev };
          delete next[item.path];
          return next;
        });
        void updateDesktopPos(item.path, finalPos);
      }
    };

    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  };

  const handleDesktopContextMenu = (e: React.MouseEvent) => {
    e.preventDefault();
    if ((e.target as HTMLElement).closest('.desktop-icon-item')) return;

    const hasFreePositioned = desktopItems.some((i) => Boolean(i.desktopPos));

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
        id: 'new-hwp',
        label: '새 한글 문서 (rhwp)',
        onClick: () => {
          openApp('hwp');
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
        id: 'auto-align',
        label: '아이콘 격자 자동 정렬',
        disabled: !hasFreePositioned,
        dividerBefore: true,
        onClick: () => {
          void resetDesktopPositions();
        },
      },
      {
        id: 'toggle-clock-widget',
        label: `시계 위젯 ${widgets.showClock ? '숨기기' : '표시'}`,
        dividerBefore: true,
        onClick: () => updateWidgets({ showClock: !widgets.showClock }),
      },
      {
        id: 'toggle-pomo-widget',
        label: `뽀모도로 위젯 ${widgets.showPomodoro ? '숨기기' : '표시'}`,
        onClick: () => updateWidgets({ showPomodoro: !widgets.showPomodoro }),
      },
      {
        id: 'toggle-todo-widget',
        label: `빠른 할 일 위젯 ${widgets.showTodo ? '숨기기' : '표시'}`,
        onClick: () => updateWidgets({ showTodo: !widgets.showTodo }),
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
        id: 'change-wallpaper',
        label: '시스템 설정 열기...',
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

    const encrypted = isEncryptedNode(item);
    const ext = getExtension(item.name);

    openContextMenu(e.clientX, e.clientY, [
      {
        id: 'open',
        label: encrypted ? '복호화 잠금 해제...' : '열기',
        onClick: () => openNode(item),
      },
      ...(item.type === 'file' && !encrypted && (isDataOrPdfNode(item) || ext === 'json')
        ? [
            {
              id: 'open-viewer',
              label: '데이터 & PDF 뷰어로 열기',
              onClick: () =>
                openApp('viewer', { filePath: item.path }, `데이터 & PDF 뷰어 — ${item.name}`),
            },
          ]
        : []),
      ...(item.type === 'file' && !encrypted && (ext === 'pdf' || item.mimeType === 'application/pdf')
        ? [
            {
              id: 'open-hwp-pdf',
              label: '한글(rhwp)로 편집 가져오기',
              onClick: () =>
                openApp('hwp', { filePath: item.path }, `한글 (rhwp) — ${item.name}`),
            },
          ]
        : []),
      ...(item.type === 'file' && !encrypted && isImageNode(item)
        ? [
            {
              id: 'open-whiteboard',
              label: '화이트보드에서 스케치 편집',
              onClick: () =>
                openApp('whiteboard', { filePath: item.path }, `화이트보드 — ${item.name}`),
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
              label: encrypted ? 'AES-256 잠금 해제' : 'AES-256 암호화 잠금 (.enc)',
              dividerBefore: true,
              onClick: () =>
                openCryptoPrompt({
                  mode: encrypted ? 'decrypt' : 'encrypt',
                  targetPath: item.path,
                }),
            },
          ]
        : []),
      {
        id: 'zip',
        label: 'ZIP으로 압축',
        dividerBefore: item.type === 'folder',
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

  const gridItems = desktopItems.filter((i) => !i.desktopPos && !liveDragPos[i.path]);
  const freeItems = desktopItems.filter((i) => Boolean(i.desktopPos || liveDragPos[i.path]));

  const renderIconCard = (item: VfsNode, freePos?: { x: number; y: number }) => {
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
        style={
          freePos
            ? {
                position: 'absolute',
                left: freePos.x,
                top: freePos.y,
                zIndex: isSelected ? 4 : 2,
              }
            : undefined
        }
        onMouseDown={(e) => handleIconMouseDown(e, item)}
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
        {gridItems.map((item) => renderIconCard(item))}
      </div>

      {freeItems.map((item) =>
        renderIconCard(item, liveDragPos[item.path] ?? item.desktopPos)
      )}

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
