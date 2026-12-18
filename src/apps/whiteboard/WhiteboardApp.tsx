import {
  Circle,
  Eraser,
  Highlighter,
  Minus,
  PenTool,
  Save,
  Square,
  Trash2,
  Undo2,
} from 'lucide-react';
import React, { useEffect, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import type { WindowInstance } from '../../os/types';

type DrawTool = 'pen' | 'highlighter' | 'line' | 'rect' | 'circle' | 'eraser';

const SWATCHES = [
  '#f8fafc',
  '#0f172a',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#f43f5e',
];

export function WhiteboardApp({ win }: { win: WindowInstance }) {
  const theme = useSystemStore((s) => s.theme);
  const notify = useSystemStore((s) => s.notify);
  const createFile = useVfsStore((s) => s.createFile);
  const getNode = useVfsStore((s) => s.getNode);

  const canvasRef = useRef<HTMLCanvasElement>(null);
  const [tool, setTool] = useState<DrawTool>('pen');
  const [color, setColor] = useState(theme === 'dark' ? '#f8fafc' : '#0f172a');
  const [strokeWidth, setStrokeWidth] = useState(3);
  const [bgDark, setBgDark] = useState(theme === 'dark');
  const [, setHistoryCount] = useState(0);

  const historyRef = useRef<ImageData[]>([]);
  const drawingRef = useRef<{
    active: boolean;
    startX: number;
    startY: number;
    snapshot: ImageData | null;
  }>({ active: false, startX: 0, startY: 0, snapshot: null });

  const fillCanvasBase = (dark: boolean) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    ctx.fillStyle = dark ? '#0d1522' : '#f8fafc';
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  };

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.width = 1280;
    canvas.height = 800;
    fillCanvasBase(bgDark);

    if (win.payload?.filePath) {
      const node = getNode(win.payload.filePath);
      if (node?.content) {
        const img = new Image();
        img.onload = () => {
          const ctx = canvas.getContext('2d');
          if (!ctx) return;
          const scale = Math.min(canvas.width / img.width, canvas.height / img.height, 1);
          const w = img.width * scale;
          const h = img.height * scale;
          ctx.drawImage(img, (canvas.width - w) / 2, (canvas.height - h) / 2, w, h);
        };
        img.src = node.content;
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [win.payload?.filePath]);

  const getCanvasCoords = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current!;
    const rect = canvas.getBoundingClientRect();
    return {
      x: ((e.clientX - rect.left) / rect.width) * canvas.width,
      y: ((e.clientY - rect.top) / rect.height) * canvas.height,
    };
  };

  const pushSnapshot = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    const snap = ctx.getImageData(0, 0, canvas.width, canvas.height);
    historyRef.current = [...historyRef.current.slice(-19), snap];
    setHistoryCount(historyRef.current.length);
  };

  const handleUndo = () => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx || historyRef.current.length === 0) return;
    const prev = historyRef.current.pop()!;
    ctx.putImageData(prev, 0, 0);
    setHistoryCount(historyRef.current.length);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;
    canvas.setPointerCapture(e.pointerId);
    pushSnapshot();

    const { x, y } = getCanvasCoords(e);
    drawingRef.current = {
      active: true,
      startX: x,
      startY: y,
      snapshot: ctx.getImageData(0, 0, canvas.width, canvas.height),
    };

    ctx.lineCap = 'round';
    ctx.lineJoin = 'round';
    ctx.strokeStyle = tool === 'eraser' ? (bgDark ? '#0d1522' : '#f8fafc') : color;
    ctx.lineWidth =
      tool === 'highlighter' ? strokeWidth * 4 : tool === 'eraser' ? strokeWidth * 5 : strokeWidth;
    ctx.globalAlpha = tool === 'highlighter' ? 0.32 : 1;

    if (tool === 'pen' || tool === 'highlighter' || tool === 'eraser') {
      ctx.beginPath();
      ctx.moveTo(x, y);
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current.active) return;
    const canvas = canvasRef.current;
    const ctx = canvas?.getContext('2d');
    if (!canvas || !ctx) return;

    const { x, y } = getCanvasCoords(e);
    const { startX, startY, snapshot } = drawingRef.current;

    if (tool === 'pen' || tool === 'highlighter' || tool === 'eraser') {
      ctx.lineTo(x, y);
      ctx.stroke();
      return;
    }

    if (snapshot) {
      ctx.putImageData(snapshot, 0, 0);
    }
    ctx.globalAlpha = 1;
    ctx.beginPath();
    if (tool === 'line') {
      ctx.moveTo(startX, startY);
      ctx.lineTo(x, y);
      ctx.stroke();
    } else if (tool === 'rect') {
      ctx.strokeRect(startX, startY, x - startX, y - startY);
    } else if (tool === 'circle') {
      const rx = Math.abs(x - startX) / 2;
      const ry = Math.abs(y - startY) / 2;
      ctx.ellipse((startX + x) / 2, (startY + y) / 2, rx, ry, 0, 0, Math.PI * 2);
      ctx.stroke();
    }
  };

  const handlePointerUp = () => {
    drawingRef.current.active = false;
    const ctx = canvasRef.current?.getContext('2d');
    if (ctx) ctx.globalAlpha = 1;
  };

  const handleSaveToPictures = async () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const stamp = new Date().toTimeString().slice(0, 5).replace(':', '');
    const saved = await createFile(`/Pictures`, `화이트보드-${stamp}.png`, dataUrl);
    notify('PNG 이미지 저장 완료', `'${saved.path}'에 스케치가 저장되었습니다.`, 'success');
  };

  const tools: { id: DrawTool; label: string; icon: React.ReactNode }[] = [
    { id: 'pen', label: '펜', icon: <PenTool size={14} /> },
    { id: 'highlighter', label: '형광펜', icon: <Highlighter size={14} /> },
    { id: 'line', label: '직선', icon: <Minus size={14} /> },
    { id: 'rect', label: '사각형', icon: <Square size={14} /> },
    { id: 'circle', label: '원', icon: <Circle size={14} /> },
    { id: 'eraser', label: '지우개', icon: <Eraser size={14} /> },
  ];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      <div className="app-toolbar" style={{ flexWrap: 'wrap', height: 'auto', padding: '7px 12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 4 }}>
          {tools.map((t) => (
            <button
              key={t.id}
              type="button"
              className={`os-btn ${tool === t.id ? 'os-btn-primary' : ''}`}
              title={t.label}
              onClick={() => setTool(t.id)}
              style={{ padding: '0 9px' }}
            >
              {t.icon}
            </button>
          ))}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {SWATCHES.map((sw) => (
            <button
              key={sw}
              type="button"
              onClick={() => setColor(sw)}
              style={{
                width: 20,
                height: 20,
                borderRadius: '50%',
                background: sw,
                border: color === sw ? '2.5px solid var(--accent)' : '1px solid rgba(148,163,184,0.4)',
                cursor: 'pointer',
              }}
            />
          ))}
          <input
            type="range"
            min={1}
            max={14}
            value={strokeWidth}
            onChange={(e) => setStrokeWidth(Number(e.target.value))}
            style={{ width: 68 }}
            title={`굵기: ${strokeWidth}px`}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="os-btn"
            onClick={handleUndo}
            disabled={historyRef.current.length === 0}
            title="실행 취소"
          >
            <Undo2 size={13.5} />
          </button>
          <button
            type="button"
            className="os-btn"
            onClick={() => {
              const nextDark = !bgDark;
              setBgDark(nextDark);
              pushSnapshot();
              fillCanvasBase(nextDark);
              setColor(nextDark ? '#f8fafc' : '#0f172a');
            }}
          >
            {bgDark ? '다크 캔버스' : '라이트 캔버스'}
          </button>
          <button
            type="button"
            className="os-btn os-btn-danger"
            onClick={() => {
              pushSnapshot();
              fillCanvasBase(bgDark);
            }}
            title="모두 지우기"
          >
            <Trash2 size={13.5} />
          </button>
          <button
            type="button"
            className="os-btn os-btn-primary"
            onClick={() => void handleSaveToPictures()}
          >
            <Save size={13.5} />
            <span>PNG 저장</span>
          </button>
        </div>
      </div>

      <div
        style={{
          flex: 1,
          minHeight: 0,
          padding: 12,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          background: 'rgba(6, 10, 17, 0.45)',
          overflow: 'hidden',
        }}
      >
        <canvas
          ref={canvasRef}
          onPointerDown={handlePointerDown}
          onPointerMove={handlePointerMove}
          onPointerUp={handlePointerUp}
          onPointerCancel={handlePointerUp}
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'contain',
            borderRadius: 10,
            border: '1px solid var(--border-subtle)',
            cursor: 'crosshair',
            touchAction: 'none',
            boxShadow: '0 12px 32px rgba(0,0,0,0.3)',
          }}
        />
      </div>
    </div>
  );
}
