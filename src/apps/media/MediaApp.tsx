import {
  ChevronLeft,
  ChevronRight,
  Image as ImageIcon,
  Monitor,
  Music,
  RotateCw,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsFiles } from '../../os/store/useVfsSelectors';
import { useVfsStore } from '../../os/store/useVfsStore';
import type { VfsNode, WindowInstance } from '../../os/types';
import { formatBytes, isAudioOrVideoNode, isImageNode } from '../../os/vfs/pathUtils';

const isMediaNode = (n: VfsNode) =>
  !n.path.startsWith('/Trash/') && (isImageNode(n) || isAudioOrVideoNode(n));
const sortByNameKo = (a: VfsNode, b: VfsNode) => a.name.localeCompare(b.name, 'ko');

export function MediaApp({ win }: { win: WindowInstance }) {
  const getNode = useVfsStore((s) => s.getNode);
  const setWallpaper = useSystemStore((s) => s.setWallpaper);
  const notify = useSystemStore((s) => s.notify);

  const mediaNodes = useVfsFiles(isMediaNode, sortByNameKo);

  const [activePath, setActivePath] = useState<string | null>(
    win.payload?.filePath ?? mediaNodes[0]?.path ?? null
  );
  const [zoom, setZoom] = useState(1);
  const [rotation, setRotation] = useState(0);

  useEffect(() => {
    if (win.payload?.filePath) {
      setActivePath(win.payload.filePath);
      setZoom(1);
      setRotation(0);
    }
  }, [win.payload?.filePath]);

  const currentNode = activePath
    ? (mediaNodes.find((m) => m.path === activePath) ?? getNode(activePath))
    : mediaNodes[0];
  const currentIdx = currentNode
    ? mediaNodes.findIndex((m) => m.path === currentNode.path)
    : -1;

  const stepMedia = (delta: number) => {
    if (mediaNodes.length === 0) return;
    const nextIdx = (currentIdx + delta + mediaNodes.length) % mediaNodes.length;
    setActivePath(mediaNodes[nextIdx].path);
    setZoom(1);
    setRotation(0);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}>
      {/* Toolbar */}
      <div className="app-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="os-btn"
            disabled={mediaNodes.length <= 1}
            onClick={() => stepMedia(-1)}
          >
            <ChevronLeft size={14} />
          </button>
          <button
            type="button"
            className="os-btn"
            disabled={mediaNodes.length <= 1}
            onClick={() => stepMedia(1)}
          >
            <ChevronRight size={14} />
          </button>
          <span style={{ fontSize: 12.5, fontWeight: 600, marginLeft: 6 }}>
            {currentNode ? currentNode.name : '미디어 없음'}
          </span>
        </div>

        {currentNode && isImageNode(currentNode) && (
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="os-btn"
              onClick={() => setZoom((z) => Math.max(0.4, Number((z - 0.2).toFixed(2))))}
              title="축소"
            >
              <ZoomOut size={13.5} />
            </button>
            <span style={{ fontSize: 11.5, minWidth: 42, textAlign: 'center' }}>
              {Math.round(zoom * 100)}%
            </span>
            <button
              type="button"
              className="os-btn"
              onClick={() => setZoom((z) => Math.min(3, Number((z + 0.2).toFixed(2))))}
              title="확대"
            >
              <ZoomIn size={13.5} />
            </button>
            <button
              type="button"
              className="os-btn"
              onClick={() => setRotation((r) => (r + 90) % 360)}
              title="90° 회전"
            >
              <RotateCw size={13.5} />
            </button>
            {currentNode.content && (
              <button
                type="button"
                className="os-btn os-btn-primary"
                onClick={() => {
                  setWallpaper(currentNode.content!);
                  notify('배경화면 변경됨', `'${currentNode.name}' 이미지를 배경화면으로 적용했습니다.`, 'success');
                }}
              >
                <Monitor size={13.5} />
                <span>배경화면 지정</span>
              </button>
            )}
          </div>
        )}
      </div>

      <div className="app-split">
        {/* Sidebar Media Library */}
        <aside className="app-sidebar" style={{ width: 196, minWidth: 180 }}>
          <div className="sidebar-section-label">미디어 라이브러리 ({mediaNodes.length})</div>
          {mediaNodes.map((item) => (
            <button
              key={item.path}
              type="button"
              className={`sidebar-nav-btn ${currentNode?.path === item.path ? 'is-active' : ''}`}
              onClick={() => {
                setActivePath(item.path);
                setZoom(1);
                setRotation(0);
              }}
            >
              {isImageNode(item) ? <ImageIcon size={14} /> : <Music size={14} />}
              <span
                style={{
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {item.name}
              </span>
            </button>
          ))}
        </aside>

        {/* Viewer Stage */}
        <div
          style={{
            flex: 1,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
            overflow: 'hidden',
            padding: 20,
            background: 'rgba(8, 12, 20, 0.45)',
          }}
        >
          {!currentNode ? (
            <div style={{ color: 'var(--text-muted)', fontSize: 13 }}>
              사진(/Pictures)이나 음악(/Music) 폴더에 미디어 파일을 추가해 보세요.
            </div>
          ) : isImageNode(currentNode) && currentNode.content ? (
            <img
              src={currentNode.content}
              alt={currentNode.name}
              style={{
                maxWidth: '100%',
                maxHeight: '100%',
                objectFit: 'contain',
                borderRadius: 10,
                boxShadow: '0 18px 46px rgba(0,0,0,0.45)',
                transform: `scale(${zoom}) rotate(${rotation}deg)`,
                transition: 'transform 0.18s ease',
              }}
            />
          ) : currentNode.mimeType.startsWith('video/') && currentNode.content ? (
            <video
              controls
              autoPlay
              src={currentNode.content}
              style={{ maxWidth: '100%', maxHeight: '100%', borderRadius: 12 }}
            />
          ) : (
            <div
              style={{
                width: 'min(420px, 100%)',
                padding: 26,
                borderRadius: 18,
                background: 'var(--surface-panel)',
                border: '1px solid var(--border-subtle)',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: 16,
              }}
            >
              <div
                style={{
                  width: 84,
                  height: 84,
                  borderRadius: 22,
                  background: 'linear-gradient(145deg, #0d9488, #0284c7)',
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                  color: '#fff',
                  boxShadow: '0 12px 30px rgba(2,132,199,0.35)',
                }}
              >
                <Music size={38} />
              </div>
              <div style={{ textAlign: 'center' }}>
                <div style={{ fontWeight: 700, fontSize: 15 }}>{currentNode.name}</div>
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4 }}>
                  {currentNode.path} · {formatBytes(currentNode.size)}
                </div>
              </div>
              <audio
                controls
                autoPlay
                src={currentNode.content}
                style={{ width: '100%' }}
              />
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
