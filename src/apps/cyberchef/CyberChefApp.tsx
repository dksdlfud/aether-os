import { Copy, ExternalLink, FolderOpen, RefreshCw, X } from 'lucide-react';
import { useCallback, useMemo, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { formatBytes, isEncryptedNode } from '../../os/vfs/pathUtils';

const CYBERCHEF_URL = 'https://gchq.github.io/CyberChef/';

export default function CyberChefApp() {
  const notify = useSystemStore((s) => s.notify);
  const nodes = useVfsStore((s) => s.nodes);

  const [reloadNonce, setReloadNonce] = useState(0);
  const [showFiles, setShowFiles] = useState(false);

  const textFiles = useMemo(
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
            n.mimeType !== 'application/pdf'
        )
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [nodes]
  );

  const handleCopyText = useCallback(
    async (text: string, name: string) => {
      try {
        await navigator.clipboard.writeText(text);
        notify('클립보드 복사 완료', `'${name}' 내용을 복사했습니다. CyberChef Input에 붙여넣으세요.`, 'success');
      } catch {
        notify('복사 실패', '브라우저 클립보드 권한을 확인해 주세요.', 'warning');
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
          className={`os-btn ${showFiles ? 'os-btn-primary' : ''}`}
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setShowFiles((v) => !v)}
        >
          <FolderOpen size={13} />
          <span>VFS 텍스트 ({textFiles.length})</span>
        </button>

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
          href={CYBERCHEF_URL}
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
          GCHQ CyberChef · Base64 · Hash · JWT · AES · Regex
        </div>
      </div>

      <div style={{ display: 'flex', flex: 1, minHeight: 0, position: 'relative' }}>
        {showFiles && (
          <aside
            style={{
              width: 230,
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
              <span>VFS 텍스트 복사</span>
              <button
                type="button"
                className="os-btn"
                style={{ width: 22, height: 22, padding: 0, justifyContent: 'center' }}
                onClick={() => setShowFiles(false)}
              >
                <X size={12} />
              </button>
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 6 }}>
              {textFiles.map((n) => (
                <button
                  key={n.path}
                  type="button"
                  onClick={() => void handleCopyText(n.content ?? '', n.name)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '7px 8px',
                    borderRadius: 6,
                    border: 'none',
                    background: 'transparent',
                    color: 'var(--text-primary)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: 6,
                    marginBottom: 2,
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                      {n.name}
                    </div>
                    <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>{formatBytes(n.size)}</div>
                  </div>
                  <Copy size={12} color="var(--text-secondary)" />
                </button>
              ))}
            </div>
          </aside>
        )}

        <iframe
          key={reloadNonce}
          src={CYBERCHEF_URL}
          title="CyberChef"
          style={{ width: '100%', height: '100%', border: 'none', background: '#ffffff' }}
          allow="clipboard-read; clipboard-write"
        />
      </div>
    </div>
  );
}
