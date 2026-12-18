import {
  FolderOpen,
  Gamepad2,
  Loader2,
  Maximize2,
  Upload,
  X,
} from 'lucide-react';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { WindowInstance } from '../../os/types';
import { formatBytes, getExtension, isEncryptedNode } from '../../os/vfs/pathUtils';
import { dataUrlToUint8, uint8ToDataUrl } from '../office/officeUtils';

const RUFFLE_SCRIPT_URL = 'https://unpkg.com/@ruffle-rs/ruffle';

interface RufflePlayerElement extends HTMLElement {
  load: (options: string | { data: Uint8Array; swfFileName?: string }) => Promise<void>;
  enterFullscreen?: () => void;
}

interface RuffleWindow extends Window {
  RufflePlayer?: {
    newest: () => { createPlayer: () => RufflePlayerElement };
  };
}

function loadRuffleScript(): Promise<void> {
  if ((window as RuffleWindow).RufflePlayer) return Promise.resolve();
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${RUFFLE_SCRIPT_URL}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Ruffle 스크립트 로드 실패')), { once: true });
      return;
    }
    const script = document.createElement('script');
    script.src = RUFFLE_SCRIPT_URL;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error('Ruffle 스크립트 로드 실패'));
    document.head.appendChild(script);
  });
}

export default function RuffleApp({ win }: { win: WindowInstance }) {
  const notify = useSystemStore((s) => s.notify);
  const nodes = useVfsStore((s) => s.nodes);
  const getNode = useVfsStore((s) => s.getNode);
  const writeFile = useVfsStore((s) => s.writeFile);
  const getUniquePath = useVfsStore((s) => s.getUniquePath);
  const updateWindowTitle = useWindowStore((s) => s.updateWindowTitle);

  const stageRef = useRef<HTMLDivElement>(null);
  const playerRef = useRef<RufflePlayerElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadedPathRef = useRef<string | null | undefined>(undefined);

  const [status, setStatus] = useState<'loading' | 'ready' | 'error'>('loading');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [activeFile, setActiveFile] = useState<string | null>(null);
  const [showDrawer, setShowDrawer] = useState(false);

  const swfFiles = useMemo(
    () =>
      Object.values(nodes)
        .filter(
          (n) =>
            n.type === 'file' &&
            !n.path.startsWith('/Trash/') &&
            !isEncryptedNode(n) &&
            getExtension(n.name) === 'swf'
        )
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [nodes]
  );

  useEffect(() => {
    let cancelled = false;
    setStatus('loading');
    loadRuffleScript()
      .then(() => {
        if (cancelled) return;
        const ruffle = (window as RuffleWindow).RufflePlayer?.newest();
        if (!ruffle || !stageRef.current) throw new Error('Ruffle 플레이어를 초기화할 수 없습니다.');
        stageRef.current.innerHTML = '';
        const player = ruffle.createPlayer();
        player.style.width = '100%';
        player.style.height = '100%';
        player.style.display = 'block';
        stageRef.current.appendChild(player);
        playerRef.current = player;
        setStatus('ready');
      })
      .catch((err) => {
        if (cancelled) return;
        setStatus('error');
        setErrorMsg(err instanceof Error ? err.message : 'Ruffle 로드 실패');
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const playBytes = useCallback(
    async (bytes: Uint8Array, name: string) => {
      const player = playerRef.current;
      if (!player) return;
      try {
        await player.load({ data: bytes, swfFileName: name });
        setActiveFile(name);
        setShowDrawer(false);
        updateWindowTitle(win.id, `Ruffle — ${name}`);
      } catch (err) {
        notify('SWF 실행 실패', err instanceof Error ? err.message : '파일을 실행할 수 없습니다.', 'warning');
      }
    },
    [notify, updateWindowTitle, win.id]
  );

  useEffect(() => {
    if (status !== 'ready') return;
    const reqPath = win.payload?.filePath ?? null;
    if (loadedPathRef.current === reqPath) return;
    loadedPathRef.current = reqPath;
    if (reqPath) {
      const node = getNode(reqPath);
      if (node && node.type === 'file' && node.content) {
        void playBytes(dataUrlToUint8(node.content), node.name);
      }
    }
  }, [getNode, playBytes, status, win.payload?.filePath]);

  const handleOpenPc = useCallback(
    async (file: File) => {
      const buf = await file.arrayBuffer();
      const bytes = new Uint8Array(buf);
      await playBytes(bytes, file.name);
      const target = getUniquePath('/Documents', file.name);
      await writeFile(target, uint8ToDataUrl(bytes, 'application/x-shockwave-flash'), 'application/x-shockwave-flash');
      notify('VFS 보관됨', `'${target}'에도 저장했습니다.`, 'info');
    },
    [getUniquePath, notify, playBytes, writeFile]
  );

  return (
    <div style={{ display: 'flex', flexDirection: 'column', width: '100%', height: '100%', overflow: 'hidden', background: '#0b0d12' }}>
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
          className={`os-btn ${showDrawer ? 'os-btn-primary' : ''}`}
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setShowDrawer((v) => !v)}
        >
          <FolderOpen size={13} />
          <span>VFS SWF ({swfFiles.length})</span>
        </button>
        <button
          type="button"
          className="os-btn os-btn-primary"
          style={{ height: 26, fontSize: 11.5, background: '#b45309', borderColor: '#b45309' }}
          disabled={status !== 'ready'}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={13} />
          <span>PC에서 .swf 열기</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".swf,application/x-shockwave-flash"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              void handleOpenPc(f);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          disabled={!activeFile}
          onClick={() => playerRef.current?.enterFullscreen?.()}
        >
          <Maximize2 size={13} />
          <span>전체 화면</span>
        </button>
        <div style={{ flex: 1, textAlign: 'right', fontSize: 11.5, color: 'var(--text-secondary)' }}>
          {activeFile ?? 'Ruffle (Rust + WASM Flash Player)'}
        </div>
      </div>

      <div style={{ display: 'flex', flex: 1, minHeight: 0, position: 'relative' }}>
        {showDrawer && (
          <aside
            style={{
              width: 220,
              flexShrink: 0,
              borderRight: '1px solid var(--border-subtle)',
              background: 'var(--surface-panel)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
              zIndex: 5,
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
              <span>VFS .swf 파일</span>
              <button
                type="button"
                className="os-btn"
                style={{ width: 22, height: 22, padding: 0, justifyContent: 'center' }}
                onClick={() => setShowDrawer(false)}
              >
                <X size={12} />
              </button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 6 }}>
              {swfFiles.length === 0 ? (
                <div style={{ padding: 10, fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                  VFS에 저장된 <code>.swf</code> 파일이 없습니다.
                </div>
              ) : (
                swfFiles.map((n) => (
                  <button
                    key={n.path}
                    type="button"
                    onClick={() => n.content && void playBytes(dataUrlToUint8(n.content), n.name)}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '7px 8px',
                      borderRadius: 6,
                      border: 'none',
                      background: activeFile === n.name ? 'var(--accent-soft)' : 'transparent',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      marginBottom: 2,
                    }}
                  >
                    <div style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {n.name}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>{formatBytes(n.size)}</div>
                  </button>
                ))
              )}
            </div>
          </aside>
        )}

        <div style={{ flex: 1, position: 'relative', minWidth: 0, minHeight: 0 }}>
          <div ref={stageRef} style={{ width: '100%', height: '100%' }} />
          {!activeFile && (
            <div
              style={{
                position: 'absolute',
                inset: 0,
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                gap: 10,
                color: '#cbd5e1',
                pointerEvents: 'none',
                textAlign: 'center',
                padding: 24,
              }}
            >
              {status === 'loading' ? (
                <>
                  <Loader2 size={28} className="spin" />
                  <div style={{ fontSize: 13 }}>Ruffle WASM 엔진 불러오는 중...</div>
                </>
              ) : status === 'error' ? (
                <div style={{ fontSize: 13, color: '#fda4af' }}>{errorMsg}</div>
              ) : (
                <>
                  <Gamepad2 size={36} color="#f59e0b" />
                  <div style={{ fontSize: 14, fontWeight: 600 }}>플래시(.swf) 파일을 선택하세요</div>
                  <div style={{ fontSize: 12, color: '#94a3b8' }}>
                    상단 <strong>PC에서 .swf 열기</strong> 또는 <strong>VFS SWF</strong>로 실행할 수 있습니다.
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
