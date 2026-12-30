import {
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  RefreshCw,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { formatBytes, isImageNode } from '../../os/vfs/pathUtils';

const MINIPAINT_URL = 'https://viliusle.github.io/miniPaint/';

export default function PhotoStudioApp() {
  const notify = useSystemStore((s) => s.notify);
  const nodes = useVfsStore((s) => s.nodes);
  const writeFile = useVfsStore((s) => s.writeFile);
  const getUniquePath = useVfsStore((s) => s.getUniquePath);

  const fileInputRef = useRef<HTMLInputElement>(null);
  const [reloadNonce, setReloadNonce] = useState(0);
  const [showGallery, setShowGallery] = useState(false);

  const imageFiles = useMemo(
    () =>
      Object.values(nodes)
        .filter((n) => n.type === 'file' && !n.path.startsWith('/Trash/') && isImageNode(n))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [nodes]
  );

  const handleImportToVfs = useCallback(
    async (file: File) => {
      try {
        const reader = new FileReader();
        const dataUrl = await new Promise<string>((resolve, reject) => {
          reader.onload = () => resolve(String(reader.result));
          reader.onerror = () => reject(reader.error ?? new Error('읽기 실패'));
          reader.readAsDataURL(file);
        });
        const target = getUniquePath('/Pictures', file.name);
        await writeFile(target, dataUrl, file.type || 'image/png');
        notify('VFS 저장 완료', `편집된 이미지를 '${target}'에 보관했습니다.`, 'success');
      } catch (err) {
        notify('저장 실패', err instanceof Error ? err.message : '이미지를 저장할 수 없습니다.', 'warning');
      }
    },
    [getUniquePath, notify, writeFile]
  );

  const handleCopyImage = useCallback(
    async (dataUrl: string, name: string) => {
      try {
        const res = await fetch(dataUrl);
        const blob = await res.blob();
        await navigator.clipboard.write([new ClipboardItem({ [blob.type || 'image/png']: blob })]);
        notify('클립보드 복사 완료', `'${name}'을 복사했습니다. miniPaint에서 Ctrl+V로 붙여넣으세요.`, 'success');
      } catch {
        notify('복사 안내', '브라우저 권한으로 자동 복사가 제한되었습니다. 다운로드 후 miniPaint로 열어주세요.', 'info');
      }
    },
    [notify]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', overflow: 'hidden' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 6,
          padding: '5px 8px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--surface-titlebar)',
          flexShrink: 0,
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          className={`os-btn ${showGallery ? 'os-btn-primary' : ''}`}
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setShowGallery((v) => !v)}
          title="VFS 이미지를 복사해 miniPaint에 Ctrl+V로 붙여넣을 수 있습니다"
        >
          <FolderOpen size={13} />
          <span>VFS 사진 ({imageFiles.length})</span>
        </button>

        <button
          type="button"
          className="os-btn os-btn-primary"
          style={{ height: 26, fontSize: 11.5, background: '#0e7490', borderColor: '#0e7490' }}
          onClick={() => fileInputRef.current?.click()}
          title="miniPaint에서 내보낸 이미지를 VFS /Pictures에 보관"
        >
          <Upload size={13} />
          <span>편집본 VFS 보관</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="image/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              void handleImportToVfs(f);
              e.target.value = '';
            }
          }}
        />

        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setReloadNonce((n) => n + 1)}
        >
          <RefreshCw size={13} />
          <span>새로고침</span>
        </button>

        <a
          href={MINIPAINT_URL}
          target="_blank"
          rel="noopener noreferrer"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5, textDecoration: 'none' }}
        >
          <ExternalLink size={13} />
          <span>새 탭</span>
        </a>

        <div
          style={{
            flex: 1,
            minWidth: 100,
            fontSize: 11,
            color: 'var(--text-secondary)',
            textAlign: 'right',
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          miniPaint · 레이어·필터·브러시 (VFS 사진 복사 → Ctrl+V)
        </div>
      </div>

      <div style={{ display: 'flex', flex: 1, minHeight: 0, position: 'relative' }}>
        {showGallery && (
          <aside
            style={{
              width: 240,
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
              <span>VFS 이미지 목록</span>
              <button
                type="button"
                className="os-btn"
                style={{ height: 22, width: 22, padding: 0, justifyContent: 'center' }}
                onClick={() => setShowGallery(false)}
              >
                <X size={12} />
              </button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 8, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {imageFiles.length === 0 ? (
                <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', padding: 8 }}>
                  VFS에 저장된 이미지가 없습니다.
                </div>
              ) : (
                imageFiles.map((img) => (
                  <div
                    key={img.path}
                    style={{
                      borderRadius: 8,
                      border: '1px solid var(--border-subtle)',
                      background: 'var(--surface-window)',
                      overflow: 'hidden',
                    }}
                  >
                    {img.content && (
                      <img
                        src={img.content}
                        alt={img.name}
                        style={{ width: '100%', height: 96, objectFit: 'cover', display: 'block' }}
                      />
                    )}
                    <div style={{ padding: 6 }}>
                      <div style={{ fontSize: 11.5, fontWeight: 500, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {img.name}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-secondary)', marginBottom: 4 }}>
                        {formatBytes(img.size)}
                      </div>
                      <div style={{ display: 'flex', gap: 4 }}>
                        <button
                          type="button"
                          className="os-btn"
                          style={{ height: 22, fontSize: 10.5, flex: 1, justifyContent: 'center' }}
                          onClick={() => img.content && void handleCopyImage(img.content, img.name)}
                        >
                          <Copy size={11} />
                          <span>복사</span>
                        </button>
                        {img.content && (
                          <a
                            href={img.content}
                            download={img.name}
                            className="os-btn"
                            style={{ height: 22, fontSize: 10.5, padding: '0 6px', textDecoration: 'none' }}
                            title="다운로드"
                          >
                            <Download size={11} />
                          </a>
                        )}
                      </div>
                    </div>
                  </div>
                ))
              )}
            </div>
          </aside>
        )}

        <iframe
          key={reloadNonce}
          src={MINIPAINT_URL}
          title="miniPaint Photo Studio"
          style={{ width: '100%', height: '100%', border: 'none', background: 'var(--surface-window)' }}
          allow="clipboard-read; clipboard-write"
        />
      </div>
    </div>
  );
}
