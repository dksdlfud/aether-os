import { UploadCloud } from 'lucide-react';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { VfsNode } from '../../os/types';
import { FILE_TAG_MAP, FILE_TAGS } from '../../os/vfs/fileTags';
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

interface GridCell {
  col: number; // 0 = rightmost column (authentic macOS Desktop order)
  row: number;
}

const GRID_CELL_W = 108;
const GRID_CELL_H = 108;
const GRID_ICON_W = 98;
const GRID_ICON_H = 98;
const GRID_PAD_RIGHT = 18;
const GRID_PAD_LEFT = 18;
const GRID_PAD_TOP = 16;
const GRID_PAD_BOTTOM = 88;

function getGridMetrics(width: number, height: number) {
  const usableW = Math.max(GRID_CELL_W, width - GRID_PAD_LEFT - GRID_PAD_RIGHT);
  const usableH = Math.max(GRID_CELL_H, height - GRID_PAD_TOP - GRID_PAD_BOTTOM);
  const cols = Math.max(1, Math.floor(usableW / GRID_CELL_W));
  const rows = Math.max(1, Math.floor(usableH / GRID_CELL_H));

  const cellToPos = (col: number, row: number): { x: number; y: number } => {
    const c = Math.max(0, Math.min(cols - 1, col));
    const r = Math.max(0, Math.min(rows - 1, row));
    const x = Math.max(GRID_PAD_LEFT, width - GRID_PAD_RIGHT - (c + 1) * GRID_CELL_W + (GRID_CELL_W - GRID_ICON_W) / 2);
    const y = GRID_PAD_TOP + r * GRID_CELL_H + (GRID_CELL_H - GRID_ICON_H) / 2;
    return { x: Math.round(x), y: Math.round(y) };
  };

  const posToCell = (x: number, y: number): GridCell => {
    const centerX = x + GRID_ICON_W / 2;
    const centerY = y + GRID_ICON_H / 2;
    const fromRight = width - GRID_PAD_RIGHT - centerX;
    const col = Math.max(0, Math.min(cols - 1, Math.floor(fromRight / GRID_CELL_W)));
    const row = Math.max(0, Math.min(rows - 1, Math.floor((centerY - GRID_PAD_TOP) / GRID_CELL_H)));
    return { col, row };
  };

  return { cols, rows, cellToPos, posToCell };
}

function findNearestFreeCell(
  target: GridCell,
  occupied: Set<string>,
  cols: number,
  rows: number
): GridCell {
  const key = (c: number, r: number) => `${c},${r}`;
  if (!occupied.has(key(target.col, target.row))) return target;

  let best: GridCell = target;
  let bestDist = Infinity;
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows; r++) {
      if (occupied.has(key(c, r))) continue;
      const d = Math.hypot(c - target.col, r - target.row);
      if (d < bestDist) {
        bestDist = d;
        best = { col: c, row: r };
      }
    }
  }
  return best;
}

export function DesktopCanvas() {
  const desktopVersion = useVfsStore((s) => s.desktopVersion);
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
  const toggleNodeTag = useVfsStore((s) => s.toggleNodeTag);
  const toggleNodeStarred = useVfsStore((s) => s.toggleNodeStarred);

  const openApp = useWindowStore((s) => s.openApp);
  const activeWindowId = useWindowStore((s) => s.activeWindowId);

  const openContextMenu = useSystemStore((s) => s.openContextMenu);
  const closeAllPopovers = useSystemStore((s) => s.closeAllPopovers);
  const openCryptoPrompt = useSystemStore((s) => s.openCryptoPrompt);
  const openQuickLook = useSystemStore((s) => s.openQuickLook);
  const widgets = useSystemStore((s) => s.widgets);
  const updateWidgets = useSystemStore((s) => s.updateWidgets);
  const desktopSnapToGrid = useSystemStore((s) => s.desktopSnapToGrid);
  const setDesktopSnapToGrid = useSystemStore((s) => s.setDesktopSnapToGrid);
  const notify = useSystemStore((s) => s.notify);

  const [selectedPaths, setSelectedPaths] = useState<string[]>([]);
  const [renamingPath, setRenamingPath] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [marquee, setMarquee] = useState<MarqueeRect | null>(null);
  const [isExternalDrag, setIsExternalDrag] = useState(false);
  const [liveDragPos, setLiveDragPos] = useState<Record<string, { x: number; y: number }>>({});
  const [draggingPath, setDraggingPath] = useState<string | null>(null);
  const [snapTargetPos, setSnapTargetPos] = useState<{ x: number; y: number } | null>(null);
  const [canvasSize, setCanvasSize] = useState(() => ({
    width: typeof window !== 'undefined' ? window.innerWidth : 1280,
    height: typeof window !== 'undefined' ? window.innerHeight - 28 : 772,
  }));

  const canvasRef = useRef<HTMLElement | null>(null);
  const iconRefs = useRef<Record<string, HTMLDivElement | null>>({});

  const desktopItems = useMemo(() => {
    void desktopVersion;
    return listChildren('/Desktop');
  }, [desktopVersion, listChildren]);

  useEffect(() => {
    const syncSize = () => {
      const rect = canvasRef.current?.getBoundingClientRect();
      if (rect && rect.width > 0 && rect.height > 0) {
        setCanvasSize({ width: rect.width, height: rect.height });
      } else {
        setCanvasSize({ width: window.innerWidth, height: window.innerHeight - 28 });
      }
    };
    syncSize();
    window.addEventListener('resize', syncSize);
    return () => window.removeEventListener('resize', syncSize);
  }, []);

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
      if (activeWindowId !== null) return;

      const mod = e.metaKey || e.ctrlKey;
      if (e.code === 'Space' && !mod && !e.altKey && selectedPaths.length === 1) {
        e.preventDefault();
        openQuickLook(selectedPaths[0]);
      } else if (mod && e.key.toLowerCase() === 'a') {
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
  }, [activeWindowId, notify, openQuickLook, pasteClipboard, selectedPaths, setClipboard, trashNode]);

  const commitRename = async () => {
    if (renamingPath && renameDraft.trim()) {
      const updated = await renameNode(renamingPath, renameDraft.trim());
      if (updated) setSelectedPaths([updated.path]);
    }
    setRenamingPath(null);
  };

  /** Clean Up: snaps every icon cleanly into its nearest unoccupied right-aligned grid cell */
  const cleanUpToGrid = async () => {
    const items = useVfsStore.getState().listChildren('/Desktop');
    if (items.length === 0) return;
    const rect = canvasRef.current?.getBoundingClientRect();
    const metrics = getGridMetrics(
      rect?.width || canvasSize.width,
      rect?.height || canvasSize.height
    );
    const occupied = new Set<string>();
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      let target: GridCell;
      if (item.desktopPos) {
        target = metrics.posToCell(item.desktopPos.x, item.desktopPos.y);
      } else {
        target = { col: Math.floor(i / metrics.rows), row: i % metrics.rows };
      }
      const free = findNearestFreeCell(target, occupied, metrics.cols, metrics.rows);
      occupied.add(`${free.col},${free.row}`);
      const pos = metrics.cellToPos(free.col, free.row);
      await updateDesktopPos(item.path, pos);
    }
    notify('아이콘 정리 완료', '바탕화면 아이콘을 격자에 맞춰 정리했습니다.', 'info');
  };

  /** Sort & arrange all Desktop icons in neat right-aligned macOS columns */
  const sortDesktopIcons = async (mode: 'name' | 'kind' | 'date' | 'size') => {
    const items = [...useVfsStore.getState().listChildren('/Desktop')];
    if (items.length === 0) return;

    items.sort((a, b) => {
      if (mode === 'name') {
        return a.name.localeCompare(b.name, 'ko');
      }
      if (mode === 'kind') {
        if (a.type !== b.type) return a.type === 'folder' ? -1 : 1;
        return getExtension(a.name).localeCompare(getExtension(b.name)) || a.name.localeCompare(b.name, 'ko');
      }
      if (mode === 'date') {
        return b.updatedAt - a.updatedAt;
      }
      return (b.size || 0) - (a.size || 0);
    });

    const rect = canvasRef.current?.getBoundingClientRect();
    const metrics = getGridMetrics(
      rect?.width || canvasSize.width,
      rect?.height || canvasSize.height
    );

    for (let i = 0; i < items.length; i++) {
      const col = Math.floor(i / metrics.rows);
      const row = i % metrics.rows;
      const pos = metrics.cellToPos(col, row);
      await updateDesktopPos(items[i].path, pos);
    }
    const labels = { name: '이름순', kind: '종류순', date: '수정일순', size: '크기순' };
    notify('바탕화면 정렬', `아이콘을 ${labels[mode]}으로 격자에 정렬했습니다.`, 'info');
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

  const handleIconMouseDown = (e: React.MouseEvent, item: VfsNode) => {
    if (e.button !== 0 || renamingPath === item.path) return;
    e.stopPropagation();

    const el = iconRefs.current[item.path];
    const canvasEl = canvasRef.current;
    if (!el || !canvasEl) return;

    const canvasRect = canvasEl.getBoundingClientRect();
    const iconRect = el.getBoundingClientRect();
    const initX = item.desktopPos ? item.desktopPos.x : iconRect.left - canvasRect.left;
    const initY = item.desktopPos ? item.desktopPos.y : iconRect.top - canvasRect.top;
    const startX = e.clientX;
    const startY = e.clientY;

    const metrics = getGridMetrics(canvasRect.width, canvasRect.height);

    // Pre-compute occupied cells of all OTHER desktop icons for collision-free snapping
    const occupied = new Set<string>();
    const allDesktop = useVfsStore.getState().listChildren('/Desktop');
    allDesktop.forEach((other, idx) => {
      if (other.path === item.path) return;
      if (other.desktopPos) {
        const c = metrics.posToCell(other.desktopPos.x, other.desktopPos.y);
        occupied.add(`${c.col},${c.row}`);
      } else {
        const otherEl = iconRefs.current[other.path];
        if (otherEl) {
          const r = otherEl.getBoundingClientRect();
          const c = metrics.posToCell(r.left - canvasRect.left, r.top - canvasRect.top);
          occupied.add(`${c.col},${c.row}`);
        } else {
          occupied.add(`${Math.floor(idx / metrics.rows)},${idx % metrics.rows}`);
        }
      }
    });

    let moved = false;
    let latestPos = { x: initX, y: initY };
    let latestSnapPos = { x: initX, y: initY };

    const onMove = (ev: MouseEvent) => {
      const dx = ev.clientX - startX;
      const dy = ev.clientY - startY;
      if (!moved && Math.hypot(dx, dy) < 6) return;
      moved = true;
      setDraggingPath(item.path);

      const x = Math.max(8, Math.min(canvasRect.width - 102, initX + dx));
      const y = Math.max(8, Math.min(canvasRect.height - 102, initY + dy));
      latestPos = { x: Math.round(x), y: Math.round(y) };
      setLiveDragPos((prev) => ({ ...prev, [item.path]: latestPos }));

      if (useSystemStore.getState().desktopSnapToGrid) {
        const cell = metrics.posToCell(latestPos.x, latestPos.y);
        const free = findNearestFreeCell(cell, occupied, metrics.cols, metrics.rows);
        latestSnapPos = metrics.cellToPos(free.col, free.row);
        setSnapTargetPos(latestSnapPos);
      } else {
        setSnapTargetPos(null);
      }
    };

    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      setDraggingPath(null);
      setSnapTargetPos(null);

      if (moved) {
        const finalPos = useSystemStore.getState().desktopSnapToGrid ? latestSnapPos : latestPos;
        void updateDesktopPos(item.path, finalPos).then(() => {
          setLiveDragPos((prev) => {
            const next = { ...prev };
            delete next[item.path];
            return next;
          });
        });
      }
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
          const folder = await createFolder('/Desktop', '새 폴더');
          setSelectedPaths([folder.path]);
          setRenamingPath(folder.path);
          setRenameDraft(folder.name);
        },
      },
      {
        id: 'new-file',
        label: '새 텍스트 문서 (.md)',
        onClick: async () => {
          const file = await createFile('/Desktop', '새-문서.md', '# 새 문서\n\n내용을 입력하세요.');
          setSelectedPaths([file.path]);
          setRenamingPath(file.path);
          setRenameDraft(file.name);
        },
      },
      {
        id: 'paste',
        label: '여기에 붙여넣기',
        shortcut: 'Ctrl+V',
        disabled: !clipboard,
        dividerBefore: true,
        onClick: () => {
          void pasteClipboard('/Desktop');
        },
      },
      {
        id: 'toggle-snap-grid',
        label: `${desktopSnapToGrid ? '✓ ' : ''}격자에 맞춰 정렬`,
        dividerBefore: true,
        onClick: () => {
          const next = !desktopSnapToGrid;
          setDesktopSnapToGrid(next);
          notify(
            '바탕화면 격자',
            next ? '아이콘 이동 시 격자에 자동 정렬됩니다.' : '자유 배치가 활성화되었습니다.',
            'info'
          );
        },
      },
      {
        id: 'cleanup-grid',
        label: '아이콘 정리 (격자 스냅)',
        onClick: () => {
          void cleanUpToGrid();
        },
      },
      {
        id: 'sort-name',
        label: '정렬 기준: 이름순',
        onClick: () => {
          void sortDesktopIcons('name');
        },
      },
      {
        id: 'sort-kind',
        label: '정렬 기준: 종류순',
        onClick: () => {
          void sortDesktopIcons('kind');
        },
      },
      {
        id: 'sort-date',
        label: '정렬 기준: 수정일순',
        onClick: () => {
          void sortDesktopIcons('date');
        },
      },
      {
        id: 'reset-grid',
        label: '아이콘 기본 위치로 초기화',
        onClick: () => {
          void resetDesktopPositions();
        },
      },
      {
        id: 'toggle-clock-widget',
        label: widgets.showClock ? '시계 위젯 숨기기' : '시계 위젯 표시',
        dividerBefore: true,
        onClick: () => updateWidgets({ showClock: !widgets.showClock }),
      },
      {
        id: 'toggle-pomo-widget',
        label: widgets.showPomodoro ? '뽀모도로 위젯 숨기기' : '뽀모도로 위젯 표시',
        onClick: () => updateWidgets({ showPomodoro: !widgets.showPomodoro }),
      },
      {
        id: 'toggle-todo-widget',
        label: widgets.showTodo ? '오늘의 할 일 위젯 숨기기' : '오늘의 할 일 위젯 표시',
        onClick: () => updateWidgets({ showTodo: !widgets.showTodo }),
      },
      {
        id: 'open-terminal',
        label: '터미널 열기',
        dividerBefore: true,
        onClick: () => openApp('terminal'),
      },
      {
        id: 'personalize',
        label: '배경화면 및 테마 설정',
        onClick: () => openApp('settings'),
      },
    ]);
  };

  const handleItemContextMenu = (e: React.MouseEvent, item: VfsNode) => {
    e.preventDefault();
    e.stopPropagation();
    setSelectedPaths([item.path]);
    const encrypted = isEncryptedNode(item);
    const ext = getExtension(item.name);

    openContextMenu(e.clientX, e.clientY, [
      {
        id: 'open',
        label: encrypted ? '복호화 잠금 해제...' : '열기',
        onClick: () => openNode(item),
      },
      {
        id: 'quicklook',
        label: '훑어보기 (Space)',
        onClick: () => openQuickLook(item.path),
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
        id: 'toggle-star',
        label: item.starred ? '★ 즐겨찾기 해제' : '☆ 즐겨찾기에 추가',
        dividerBefore: true,
        onClick: () => void toggleNodeStarred(item.path),
      },
      ...FILE_TAGS.map((tag) => {
        const hasTag = Boolean(item.tags?.includes(tag.id));
        return {
          id: `tag-${tag.id}`,
          label: `${hasTag ? '✓ ' : '• '}태그: ${tag.label}`,
          onClick: () => void toggleNodeTag(item.path, tag.id),
        };
      }),
      {
        id: 'rename',
        label: '이름 바꾸기',
        shortcut: 'F2',
        dividerBefore: true,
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

  // Subtle grid guide cells shown while dragging an icon with snap-to-grid enabled
  const gridOverlayCells = (() => {
    if (!draggingPath || !desktopSnapToGrid) return null;
    const metrics = getGridMetrics(canvasSize.width, canvasSize.height);
    const cells: { key: string; x: number; y: number }[] = [];
    for (let c = 0; c < metrics.cols; c++) {
      for (let r = 0; r < metrics.rows; r++) {
        const p = metrics.cellToPos(c, r);
        cells.push({ key: `${c}-${r}`, x: p.x, y: p.y });
      }
    }
    return cells;
  })();

  const renderIconCard = (item: VfsNode, freePos?: { x: number; y: number }) => {
    const isSelected = selectedPaths.includes(item.path);
    const isRenaming = renamingPath === item.path;
    const isBeingDragged = draggingPath === item.path;
    const tags = item.tags ?? [];
    return (
      <div
        key={item.path}
        ref={(el) => {
          iconRefs.current[item.path] = el;
        }}
        id={`desktop-icon-${item.name}`}
        className={`desktop-icon-item ${isSelected ? 'is-selected' : ''} ${isBeingDragged ? 'is-dragging' : ''}`}
        style={
          freePos
            ? {
                position: 'absolute',
                left: freePos.x,
                top: freePos.y,
                zIndex: isBeingDragged ? 8 : isSelected ? 4 : 3,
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
          <span className="desktop-icon-label">
            {item.starred && (
              <span style={{ color: '#ffd60a', marginRight: 3 }} title="즐겨찾기">
                ★
              </span>
            )}
            {tags.length > 0 && (
              <span
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 2.5,
                  marginRight: 4,
                  verticalAlign: 'middle',
                }}
              >
                {tags.map((tid) => (
                  <span
                    key={tid}
                    title={FILE_TAG_MAP[tid].label}
                    style={{
                      width: 6.5,
                      height: 6.5,
                      borderRadius: '50%',
                      background: FILE_TAG_MAP[tid].color,
                      boxShadow: '0 0 0 1px rgba(0,0,0,0.45)',
                    }}
                  />
                ))}
              </span>
            )}
            {item.name}
          </span>
        )}
      </div>
    );
  };

  return (
    <main
      ref={canvasRef}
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
      {/* Live Desktop Grid Guide & Snap Cell Ghost while dragging */}
      {gridOverlayCells && (
        <div className="desktop-grid-overlay" aria-hidden="true">
          {gridOverlayCells.map((cell) => (
            <div
              key={cell.key}
              className="desktop-grid-cell-guide"
              style={{
                left: cell.x,
                top: cell.y,
                width: GRID_ICON_W,
                height: GRID_ICON_H,
              }}
            />
          ))}
          {snapTargetPos && (
            <div
              className="desktop-grid-target"
              style={{
                left: snapTargetPos.x,
                top: snapTargetPos.y,
                width: GRID_ICON_W,
                height: GRID_ICON_H,
              }}
            />
          )}
        </div>
      )}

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
