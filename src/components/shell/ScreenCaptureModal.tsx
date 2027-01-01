import {
  ArrowUpRight,
  Camera,
  Check,
  ClipboardCopy,
  Crop,
  Download,
  Grid2x2,
  Highlighter,
  PenTool,
  RefreshCw,
  RotateCcw,
  Save,
  Square,
  Type,
  Undo2,
  X,
} from 'lucide-react';
import { domToCanvas } from 'modern-screenshot';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';

type AnnotationTool = 'arrow' | 'rect' | 'highlight' | 'pen' | 'mosaic' | 'text' | 'crop';

interface Point {
  x: number;
  y: number;
}

interface TextDraft {
  canvasX: number;
  canvasY: number;
  screenX: number;
  screenY: number;
  value: string;
}

const COLORS = [
  { hex: '#ff453a', label: '빨강' },
  { hex: '#ff9f0a', label: '주황' },
  { hex: '#ffd60a', label: '노랑' },
  { hex: '#30d158', label: '초록' },
  { hex: '#0a84ff', label: '파랑' },
  { hex: '#ffffff', label: '흰색' },
];

const STROKE_WIDTHS = [3, 5, 9, 14];

const TOOLS: { id: AnnotationTool; label: string; icon: React.ReactNode }[] = [
  { id: 'arrow', label: '화살표', icon: <ArrowUpRight size={15} /> },
  { id: 'rect', label: '사각형', icon: <Square size={14} /> },
  { id: 'highlight', label: '형광펜', icon: <Highlighter size={14.5} /> },
  { id: 'pen', label: '펜', icon: <PenTool size={14.5} /> },
  { id: 'mosaic', label: '모자이크', icon: <Grid2x2 size={14.5} /> },
  { id: 'text', label: '텍스트', icon: <Type size={14.5} /> },
  { id: 'crop', label: '자르기', icon: <Crop size={14.5} /> },
];

function cloneCanvas(src: HTMLCanvasElement): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = src.width;
  c.height = src.height;
  const ctx = c.getContext('2d');
  if (ctx) ctx.drawImage(src, 0, 0);
  return c;
}

function drawArrow(
  ctx: CanvasRenderingContext2D,
  from: Point,
  to: Point,
  color: string,
  width: number
) {
  const dx = to.x - from.x;
  const dy = to.y - from.y;
  const dist = Math.hypot(dx, dy);
  if (dist < 4) return;

  const angle = Math.atan2(dy, dx);
  const headLen = Math.max(14, width * 4.2);
  const shaftEnd = {
    x: to.x - Math.cos(angle) * (headLen * 0.65),
    y: to.y - Math.sin(angle) * (headLen * 0.65),
  };

  ctx.save();
  ctx.strokeStyle = color;
  ctx.fillStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  ctx.beginPath();
  ctx.moveTo(from.x, from.y);
  ctx.lineTo(shaftEnd.x, shaftEnd.y);
  ctx.stroke();

  ctx.beginPath();
  ctx.moveTo(to.x, to.y);
  ctx.lineTo(
    to.x - headLen * Math.cos(angle - Math.PI / 6.2),
    to.y - headLen * Math.sin(angle - Math.PI / 6.2)
  );
  ctx.lineTo(
    to.x - headLen * Math.cos(angle + Math.PI / 6.2),
    to.y - headLen * Math.sin(angle + Math.PI / 6.2)
  );
  ctx.closePath();
  ctx.fill();
  ctx.restore();
}

function drawFreehand(
  ctx: CanvasRenderingContext2D,
  points: Point[],
  color: string,
  width: number,
  alpha = 1
) {
  if (points.length < 2) return;
  ctx.save();
  ctx.globalAlpha = alpha;
  ctx.strokeStyle = color;
  ctx.lineWidth = width;
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';
  ctx.beginPath();
  ctx.moveTo(points[0].x, points[0].y);
  for (let i = 1; i < points.length; i++) {
    ctx.lineTo(points[i].x, points[i].y);
  }
  ctx.stroke();
  ctx.restore();
}

function applyMosaicRegion(
  ctx: CanvasRenderingContext2D,
  baseCanvas: HTMLCanvasElement,
  from: Point,
  to: Point,
  blockSize = 14
) {
  const x = Math.max(0, Math.floor(Math.min(from.x, to.x)));
  const y = Math.max(0, Math.floor(Math.min(from.y, to.y)));
  const w = Math.min(baseCanvas.width - x, Math.ceil(Math.abs(to.x - from.x)));
  const h = Math.min(baseCanvas.height - y, Math.ceil(Math.abs(to.y - from.y)));
  if (w < 4 || h < 4) return;

  const scale = Math.max(6, Math.round(blockSize));
  const sw = Math.max(1, Math.round(w / scale));
  const sh = Math.max(1, Math.round(h / scale));

  const tiny = document.createElement('canvas');
  tiny.width = sw;
  tiny.height = sh;
  const tctx = tiny.getContext('2d');
  if (!tctx) return;
  tctx.drawImage(baseCanvas, x, y, w, h, 0, 0, sw, sh);

  ctx.save();
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage(tiny, 0, 0, sw, sh, x, y, w, h);
  ctx.restore();
}

function buildCaptureFilename(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, '0');
  return `capture-${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}-${pad(d.getHours())}${pad(d.getMinutes())}${pad(d.getSeconds())}.png`;
}

export function ScreenCaptureModal() {
  const setScreenCaptureOpen = useSystemStore((s) => s.setScreenCaptureOpen);
  const notify = useSystemStore((s) => s.notify);
  const createFile = useVfsStore((s) => s.createFile);
  const windows = useWindowStore((s) => s.windows);
  const activeSpaceId = useWindowStore((s) => s.activeSpaceId);

  const visibleWindows = useMemo(
    () =>
      windows.filter(
        (w) => !w.isMinimized && (w.spaceId === activeSpaceId || w.spaceId === undefined)
      ),
    [windows, activeSpaceId]
  );

  const [targetId, setTargetId] = useState<string>('desktop');
  const [capturing, setCapturing] = useState<boolean>(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [tool, setTool] = useState<AnnotationTool>('arrow');
  const [color, setColor] = useState<string>('#ff453a');
  const [strokeWidth, setStrokeWidth] = useState<number>(5);
  const [undoDepth, setUndoDepth] = useState<number>(0);
  const [imageDims, setImageDims] = useState<{ w: number; h: number }>({ w: 0, h: 0 });
  const [textDraft, setTextDraft] = useState<TextDraft | null>(null);
  const [savedPath, setSavedPath] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  const displayCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const historyRef = useRef<HTMLCanvasElement[]>([]);
  const originalRef = useRef<HTMLCanvasElement | null>(null);
  const drawingRef = useRef<{
    active: boolean;
    start: Point;
    points: Point[];
  }>({ active: false, start: { x: 0, y: 0 }, points: [] });

  const renderCommittedToDisplay = useCallback(() => {
    const display = displayCanvasRef.current;
    const latest = historyRef.current[historyRef.current.length - 1];
    if (!display || !latest) return;
    if (display.width !== latest.width || display.height !== latest.height) {
      display.width = latest.width;
      display.height = latest.height;
    }
    const ctx = display.getContext('2d');
    if (!ctx) return;
    ctx.clearRect(0, 0, display.width, display.height);
    ctx.drawImage(latest, 0, 0);
  }, []);

  const captureTarget = useCallback(
    async (nextTarget: string) => {
      setCapturing(true);
      setErrorMsg(null);
      setSavedPath(null);
      setTextDraft(null);

      // Give React one frame so the backdrop is clearly marked and stable
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));

      try {
        const el: HTMLElement | null =
          nextTarget === 'desktop'
            ? (document.querySelector('.os-root') as HTMLElement | null)
            : (document.getElementById(`os-window-${nextTarget}`) as HTMLElement | null);

        if (!el) {
          setErrorMsg('캡처할 대상을 찾을 수 없습니다.');
          setCapturing(false);
          return;
        }

        const scale = Math.min(window.devicePixelRatio || 1, 1.5);
        const canvas = await domToCanvas(el, {
          scale,
          filter: (node) => {
            if (node instanceof HTMLElement && node.id === 'screen-capture-backdrop') {
              return false;
            }
            return true;
          },
          fetch: {
            requestInit: { mode: 'cors' },
            bypassingCache: false,
          },
        });

        originalRef.current = cloneCanvas(canvas);
        historyRef.current = [cloneCanvas(canvas)];
        setUndoDepth(0);
        setImageDims({ w: canvas.width, h: canvas.height });
        setCapturing(false);

        requestAnimationFrame(() => {
          renderCommittedToDisplay();
        });
      } catch (err) {
        setErrorMsg(
          err instanceof Error
            ? `화면 캡처 중 오류가 발생했습니다: ${err.message}`
            : '화면 캡처에 실패했습니다.'
        );
        setCapturing(false);
      }
    },
    [renderCommittedToDisplay]
  );

  useEffect(() => {
    let cancelled = false;
    const run = async () => {
      if (cancelled) return;
      await captureTarget('desktop');
    };
    void run();
    return () => {
      cancelled = true;
    };
  }, [captureTarget]);

  useEffect(() => {
    if (!capturing && imageDims.w > 0) {
      renderCommittedToDisplay();
    }
  }, [capturing, imageDims, renderCommittedToDisplay]);

  const pushSnapshot = useCallback(
    (nextCanvas: HTMLCanvasElement) => {
      const nextStack = [...historyRef.current, nextCanvas];
      if (nextStack.length > 26) {
        nextStack.shift();
      }
      historyRef.current = nextStack;
      setUndoDepth(nextStack.length - 1);
      setImageDims({ w: nextCanvas.width, h: nextCanvas.height });
      setSavedPath(null);
      renderCommittedToDisplay();
    },
    [renderCommittedToDisplay]
  );

  const handleUndo = useCallback(() => {
    if (historyRef.current.length <= 1) return;
    historyRef.current = historyRef.current.slice(0, -1);
    const latest = historyRef.current[historyRef.current.length - 1];
    setUndoDepth(historyRef.current.length - 1);
    setImageDims({ w: latest.width, h: latest.height });
    setSavedPath(null);
    renderCommittedToDisplay();
  }, [renderCommittedToDisplay]);

  const handleReset = useCallback(() => {
    if (!originalRef.current) return;
    const fresh = cloneCanvas(originalRef.current);
    historyRef.current = [fresh];
    setUndoDepth(0);
    setImageDims({ w: fresh.width, h: fresh.height });
    setSavedPath(null);
    setTextDraft(null);
    renderCommittedToDisplay();
  }, [renderCommittedToDisplay]);

  const handleSaveAndCopy = useCallback(async () => {
    const latest = historyRef.current[historyRef.current.length - 1];
    if (!latest || saving) return;
    setSaving(true);
    try {
      const dataUrl = latest.toDataURL('image/png');
      const filename = buildCaptureFilename();
      const created = await createFile('/Pictures', filename, dataUrl);
      setSavedPath(created.path);

      let copiedImage = false;
      if (navigator.clipboard && 'write' in navigator.clipboard && typeof ClipboardItem !== 'undefined') {
        try {
          const blob = await new Promise<Blob | null>((resolve) =>
            latest.toBlob((b) => resolve(b), 'image/png')
          );
          if (blob) {
            await navigator.clipboard.write([new ClipboardItem({ 'image/png': blob })]);
            copiedImage = true;
          }
        } catch {
          copiedImage = false;
        }
      }

      notify(
        '화면 캡처 저장 완료',
        copiedImage
          ? `${created.path}에 저장하고 이미지를 클립보드에 복사했습니다.`
          : `${created.path}에 PNG 파일로 저장했습니다.`,
        'success'
      );
    } catch {
      notify('저장 실패', '캡처 이미지를 저장하지 못했습니다.', 'warning');
    } finally {
      setSaving(false);
    }
  }, [createFile, notify, saving]);

  const handleDownloadPng = useCallback(() => {
    const latest = historyRef.current[historyRef.current.length - 1];
    if (!latest) return;
    const a = document.createElement('a');
    a.href = latest.toDataURL('image/png');
    a.download = buildCaptureFilename();
    a.click();
  }, []);

  const commitTextDraft = useCallback(() => {
    if (!textDraft) return;
    const text = textDraft.value.trim();
    const base = historyRef.current[historyRef.current.length - 1];
    setTextDraft(null);
    if (!text || !base) return;

    const next = cloneCanvas(base);
    const ctx = next.getContext('2d');
    if (!ctx) return;
    const fontSize = Math.max(18, strokeWidth * 4 + 8);
    ctx.save();
    ctx.font = `700 ${fontSize}px -apple-system, BlinkMacSystemFont, "Apple SD Gothic Neo", sans-serif`;
    ctx.textBaseline = 'top';
    ctx.lineJoin = 'round';
    ctx.lineWidth = Math.max(4, fontSize * 0.16);
    ctx.strokeStyle = 'rgba(0, 0, 0, 0.72)';
    ctx.strokeText(text, textDraft.canvasX, textDraft.canvasY);
    ctx.fillStyle = color;
    ctx.fillText(text, textDraft.canvasX, textDraft.canvasY);
    ctx.restore();
    pushSnapshot(next);
  }, [color, pushSnapshot, strokeWidth, textDraft]);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        if (textDraft) {
          setTextDraft(null);
        } else {
          setScreenCaptureOpen(false);
        }
        return;
      }
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 'z' && !textDraft) {
        e.preventDefault();
        handleUndo();
      } else if (mod && e.key.toLowerCase() === 's' && !textDraft) {
        e.preventDefault();
        void handleSaveAndCopy();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [handleSaveAndCopy, handleUndo, setScreenCaptureOpen, textDraft]);

  const getCanvasPoint = (e: React.PointerEvent<HTMLCanvasElement>): Point => {
    const canvas = displayCanvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    const scaleX = canvas.width / rect.width;
    const scaleY = canvas.height / rect.height;
    return {
      x: (e.clientX - rect.left) * scaleX,
      y: (e.clientY - rect.top) * scaleY,
    };
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (capturing || !displayCanvasRef.current) return;
    if (textDraft) {
      commitTextDraft();
    }
    const pt = getCanvasPoint(e);

    if (tool === 'text') {
      const rect = displayCanvasRef.current.getBoundingClientRect();
      setTextDraft({
        canvasX: pt.x,
        canvasY: pt.y,
        screenX: e.clientX - rect.left,
        screenY: e.clientY - rect.top,
        value: '',
      });
      return;
    }

    e.currentTarget.setPointerCapture(e.pointerId);
    drawingRef.current = {
      active: true,
      start: pt,
      points: [pt],
    };
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current.active || !displayCanvasRef.current) return;
    const base = historyRef.current[historyRef.current.length - 1];
    const ctx = displayCanvasRef.current.getContext('2d');
    if (!base || !ctx) return;

    const pt = getCanvasPoint(e);
    drawingRef.current.points.push(pt);
    const start = drawingRef.current.start;

    ctx.clearRect(0, 0, displayCanvasRef.current.width, displayCanvasRef.current.height);
    ctx.drawImage(base, 0, 0);

    if (tool === 'arrow') {
      drawArrow(ctx, start, pt, color, strokeWidth);
    } else if (tool === 'rect') {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = strokeWidth;
      ctx.lineJoin = 'round';
      ctx.strokeRect(
        Math.min(start.x, pt.x),
        Math.min(start.y, pt.y),
        Math.abs(pt.x - start.x),
        Math.abs(pt.y - start.y)
      );
      ctx.restore();
    } else if (tool === 'pen') {
      drawFreehand(ctx, drawingRef.current.points, color, strokeWidth, 1);
    } else if (tool === 'highlight') {
      drawFreehand(ctx, drawingRef.current.points, color, strokeWidth * 4.2, 0.36);
    } else if (tool === 'mosaic') {
      applyMosaicRegion(ctx, base, start, pt, Math.max(10, strokeWidth * 2.4));
      ctx.save();
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.85)';
      ctx.setLineDash([6, 4]);
      ctx.lineWidth = 1.5;
      ctx.strokeRect(
        Math.min(start.x, pt.x),
        Math.min(start.y, pt.y),
        Math.abs(pt.x - start.x),
        Math.abs(pt.y - start.y)
      );
      ctx.restore();
    } else if (tool === 'crop') {
      const rx = Math.min(start.x, pt.x);
      const ry = Math.min(start.y, pt.y);
      const rw = Math.abs(pt.x - start.x);
      const rh = Math.abs(pt.y - start.y);
      ctx.save();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.52)';
      ctx.fillRect(0, 0, base.width, base.height);
      if (rw > 2 && rh > 2) {
        ctx.drawImage(base, rx, ry, rw, rh, rx, ry, rw, rh);
        ctx.strokeStyle = '#ffffff';
        ctx.lineWidth = 2;
        ctx.setLineDash([6, 4]);
        ctx.strokeRect(rx, ry, rw, rh);
      }
      ctx.restore();
    }
  };

  const handlePointerUp = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current.active) return;
    drawingRef.current.active = false;
    const base = historyRef.current[historyRef.current.length - 1];
    if (!base) return;

    const pt = getCanvasPoint(e);
    const start = drawingRef.current.start;
    const points = [...drawingRef.current.points, pt];

    if (tool === 'crop') {
      const rx = Math.max(0, Math.floor(Math.min(start.x, pt.x)));
      const ry = Math.max(0, Math.floor(Math.min(start.y, pt.y)));
      const rw = Math.min(base.width - rx, Math.ceil(Math.abs(pt.x - start.x)));
      const rh = Math.min(base.height - ry, Math.ceil(Math.abs(pt.y - start.y)));
      if (rw >= 24 && rh >= 24) {
        const cropped = document.createElement('canvas');
        cropped.width = rw;
        cropped.height = rh;
        const cctx = cropped.getContext('2d');
        if (cctx) {
          cctx.drawImage(base, rx, ry, rw, rh, 0, 0, rw, rh);
          pushSnapshot(cropped);
          setTool('arrow');
          return;
        }
      }
      renderCommittedToDisplay();
      return;
    }

    const dist = Math.hypot(pt.x - start.x, pt.y - start.y);
    if (dist < 3 && points.length < 3) {
      renderCommittedToDisplay();
      return;
    }

    const next = cloneCanvas(base);
    const ctx = next.getContext('2d');
    if (!ctx) return;

    if (tool === 'arrow') {
      drawArrow(ctx, start, pt, color, strokeWidth);
    } else if (tool === 'rect') {
      ctx.save();
      ctx.strokeStyle = color;
      ctx.lineWidth = strokeWidth;
      ctx.lineJoin = 'round';
      ctx.strokeRect(
        Math.min(start.x, pt.x),
        Math.min(start.y, pt.y),
        Math.abs(pt.x - start.x),
        Math.abs(pt.y - start.y)
      );
      ctx.restore();
    } else if (tool === 'pen') {
      drawFreehand(ctx, points, color, strokeWidth, 1);
    } else if (tool === 'highlight') {
      drawFreehand(ctx, points, color, strokeWidth * 4.2, 0.36);
    } else if (tool === 'mosaic') {
      applyMosaicRegion(ctx, base, start, pt, Math.max(10, strokeWidth * 2.4));
    }

    pushSnapshot(next);
  };

  return (
    <div
      id="screen-capture-backdrop"
      style={{
        position: 'fixed',
        inset: 0,
        zIndex: 99980,
        background: 'rgba(10, 12, 18, 0.72)',
        backdropFilter: 'blur(18px) saturate(150%)',
        WebkitBackdropFilter: 'blur(18px) saturate(150%)',
        display: 'flex',
        flexDirection: 'column',
        padding: '16px 20px 18px',
        gap: 12,
        color: '#f5f7fb',
      }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setScreenCaptureOpen(false);
      }}
    >
      {/* Top Bar: Capture Target + Actions */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          gap: 12,
          padding: '9px 14px',
          borderRadius: 14,
          background: 'rgba(28, 30, 38, 0.88)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
          flexWrap: 'wrap',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span
            style={{
              display: 'inline-flex',
              alignItems: 'center',
              gap: 6,
              fontWeight: 700,
              fontSize: 13.5,
            }}
          >
            <Camera size={16} color="#0a84ff" />
            <span>화면 캡처 & 어노테이션</span>
          </span>

          <select
            className="os-input"
            value={targetId}
            onChange={(e) => {
              const next = e.target.value;
              setTargetId(next);
              void captureTarget(next);
            }}
            style={{
              height: 28,
              fontSize: 12,
              background: 'rgba(255,255,255,0.08)',
              color: '#f5f7fb',
              border: '1px solid rgba(255,255,255,0.16)',
              minWidth: 168,
            }}
          >
            <option value="desktop" style={{ color: '#111' }}>
              전체 AetherOS 데스크톱
            </option>
            {visibleWindows.map((win) => (
              <option key={win.id} value={win.id} style={{ color: '#111' }}>
                창: {win.title}
              </option>
            ))}
          </select>

          <button
            type="button"
            className="os-btn"
            onClick={() => void captureTarget(targetId)}
            disabled={capturing}
            style={{ height: 28, fontSize: 12 }}
          >
            <RefreshCw size={13} className={capturing ? 'spin' : undefined} />
            <span>다시 캡처</span>
          </button>

          {imageDims.w > 0 && (
            <span style={{ fontSize: 11.5, color: 'rgba(255,255,255,0.58)' }}>
              {imageDims.w} × {imageDims.h}px
            </span>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 7, flexWrap: 'wrap' }}>
          {savedPath && (
            <span
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: 4,
                fontSize: 11.5,
                color: '#30d158',
                background: 'rgba(48, 209, 88, 0.14)',
                border: '1px solid rgba(48, 209, 88, 0.35)',
                padding: '3px 8px',
                borderRadius: 999,
              }}
            >
              <Check size={12} />
              <span>{savedPath}</span>
            </span>
          )}

          <button
            type="button"
            className="os-btn"
            onClick={handleDownloadPng}
            disabled={capturing || imageDims.w === 0}
            style={{ height: 30, fontSize: 12 }}
          >
            <Download size={13.5} />
            <span>PNG 다운로드</span>
          </button>

          <button
            type="button"
            className="os-btn os-btn-primary"
            onClick={() => void handleSaveAndCopy()}
            disabled={capturing || saving || imageDims.w === 0}
            style={{ height: 30, fontSize: 12 }}
          >
            {saving ? <Save size={13.5} /> : <ClipboardCopy size={13.5} />}
            <span>/Pictures 저장 + 클립보드 복사</span>
          </button>

          <button
            type="button"
            onClick={() => setScreenCaptureOpen(false)}
            title="닫기 (Esc)"
            style={{
              width: 30,
              height: 30,
              borderRadius: 8,
              border: '1px solid rgba(255,255,255,0.14)',
              background: 'rgba(255,255,255,0.08)',
              color: '#f5f7fb',
              display: 'inline-flex',
              alignItems: 'center',
              justifyContent: 'center',
              cursor: 'pointer',
            }}
          >
            <X size={15} />
          </button>
        </div>
      </div>

      {/* Main Canvas Stage */}
      <div
        style={{
          flex: 1,
          minHeight: 0,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          position: 'relative',
          overflow: 'hidden',
          borderRadius: 14,
          background: 'rgba(0, 0, 0, 0.34)',
          border: '1px solid rgba(255, 255, 255, 0.1)',
          padding: 16,
        }}
      >
        {capturing ? (
          <div style={{ textAlign: 'center', color: 'rgba(255,255,255,0.75)', fontSize: 13.5 }}>
            화면을 캡처하는 중...
          </div>
        ) : errorMsg ? (
          <div style={{ textAlign: 'center', color: '#ff6961', fontSize: 13.5 }}>{errorMsg}</div>
        ) : (
          <div
            style={{
              position: 'relative',
              display: 'inline-flex',
              maxWidth: '100%',
              maxHeight: '100%',
              boxShadow: '0 20px 60px rgba(0, 0, 0, 0.55)',
              borderRadius: 8,
              overflow: 'hidden',
            }}
          >
            <canvas
              ref={displayCanvasRef}
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={handlePointerUp}
              style={{
                display: 'block',
                maxWidth: '100%',
                maxHeight: 'calc(100vh - 196px)',
                width: 'auto',
                height: 'auto',
                cursor: tool === 'text' ? 'text' : 'crosshair',
                touchAction: 'none',
              }}
            />

            {textDraft && (
              <input
                autoFocus
                value={textDraft.value}
                onChange={(e) =>
                  setTextDraft((prev) => (prev ? { ...prev, value: e.target.value } : null))
                }
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    commitTextDraft();
                  } else if (e.key === 'Escape') {
                    e.preventDefault();
                    setTextDraft(null);
                  }
                }}
                onBlur={commitTextDraft}
                placeholder="텍스트 입력 후 Enter..."
                style={{
                  position: 'absolute',
                  left: Math.max(8, textDraft.screenX),
                  top: Math.max(8, textDraft.screenY - 12),
                  minWidth: 160,
                  padding: '4px 9px',
                  borderRadius: 7,
                  border: `1.5px solid ${color}`,
                  background: 'rgba(18, 20, 26, 0.88)',
                  color,
                  fontSize: 14,
                  fontWeight: 700,
                  outline: 'none',
                  boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
                }}
              />
            )}
          </div>
        )}
      </div>

      {/* Bottom Floating Annotation Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 14,
          padding: '8px 16px',
          borderRadius: 14,
          background: 'rgba(28, 30, 38, 0.9)',
          border: '1px solid rgba(255, 255, 255, 0.14)',
          boxShadow: '0 10px 30px rgba(0, 0, 0, 0.35)',
          flexWrap: 'wrap',
        }}
      >
        {/* Tool Buttons */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {TOOLS.map((t) => {
            const active = tool === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setTool(t.id)}
                title={t.label}
                style={{
                  display: 'inline-flex',
                  alignItems: 'center',
                  gap: 5,
                  height: 30,
                  padding: '0 10px',
                  borderRadius: 8,
                  border: active
                    ? '1px solid rgba(10, 132, 255, 0.7)'
                    : '1px solid transparent',
                  background: active ? 'rgba(10, 132, 255, 0.28)' : 'transparent',
                  color: active ? '#ffffff' : 'rgba(255,255,255,0.78)',
                  fontSize: 12,
                  fontWeight: active ? 600 : 500,
                  cursor: 'pointer',
                }}
              >
                {t.icon}
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>

        <span style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.16)' }} />

        {/* Color Swatches */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {COLORS.map((c) => {
            const active = color === c.hex;
            return (
              <button
                key={c.hex}
                type="button"
                title={c.label}
                onClick={() => setColor(c.hex)}
                style={{
                  width: 18,
                  height: 18,
                  borderRadius: '50%',
                  background: c.hex,
                  border: active ? '2px solid #ffffff' : '1px solid rgba(255,255,255,0.35)',
                  boxShadow: active ? '0 0 0 2px rgba(10, 132, 255, 0.85)' : 'none',
                  cursor: 'pointer',
                  padding: 0,
                }}
              />
            );
          })}
        </div>

        <span style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.16)' }} />

        {/* Stroke Widths */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          {STROKE_WIDTHS.map((w) => {
            const active = strokeWidth === w;
            return (
              <button
                key={w}
                type="button"
                title={`두께 ${w}px`}
                onClick={() => setStrokeWidth(w)}
                style={{
                  width: 26,
                  height: 26,
                  borderRadius: 7,
                  border: active
                    ? '1px solid rgba(10, 132, 255, 0.7)'
                    : '1px solid rgba(255,255,255,0.12)',
                  background: active ? 'rgba(10, 132, 255, 0.28)' : 'rgba(255,255,255,0.05)',
                  display: 'inline-flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  cursor: 'pointer',
                }}
              >
                <span
                  style={{
                    width: Math.min(14, w + 2),
                    height: Math.min(14, w + 2),
                    borderRadius: '50%',
                    background: '#ffffff',
                  }}
                />
              </button>
            );
          })}
        </div>

        <span style={{ width: 1, height: 20, background: 'rgba(255,255,255,0.16)' }} />

        {/* Undo / Reset */}
        <div style={{ display: 'flex', alignItems: 'center', gap: 5 }}>
          <button
            type="button"
            className="os-btn"
            onClick={handleUndo}
            disabled={undoDepth === 0}
            title="실행 취소 (Ctrl+Z)"
            style={{ height: 28, fontSize: 12 }}
          >
            <Undo2 size={13.5} />
            <span>되돌리기</span>
          </button>
          <button
            type="button"
            className="os-btn"
            onClick={handleReset}
            disabled={undoDepth === 0}
            title="원본 캡처로 복원"
            style={{ height: 28, fontSize: 12 }}
          >
            <RotateCcw size={13} />
            <span>초기화</span>
          </button>
        </div>
      </div>
    </div>
  );
}
