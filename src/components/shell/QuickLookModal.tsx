import {
  ChevronLeft,
  ChevronRight,
  Code2,
  ExternalLink,
  Eye,
  FileText,
  Folder,
  Lock,
  LockOpen,
  Type,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import { marked } from 'marked';
import { lazy, Suspense, useEffect, useMemo, useState } from 'react';
import { FONTS_DIR, parseFontFamilyFromFilename } from '../../os/fonts/fontManager';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { sanitizeMarkdownHtml } from '../../os/utils/sanitizeHtml';
import {
  formatBytes,
  getExtension,
  guessMimeType,
  is3dModelNode,
  isAudioOrVideoNode,
  isEncryptedNode,
  isFontNode,
  isImageNode,
} from '../../os/vfs/pathUtils';
import { VfsNodeGlyph } from '../ui/OsIcons';

const QuickLook3DPreview = lazy(() => import('./QuickLook3DPreview'));

function FontQuickLookPreview({
  fileName,
  content,
  path,
}: {
  fileName: string;
  content: string;
  path: string;
}) {
  const copyNode = useVfsStore((s) => s.copyNode);
  const notify = useSystemStore((s) => s.notify);
  const [sampleText, setSampleText] = useState(
    '다람쥐 헌 쳇바퀴에 타고파 · The quick brown fox 0123456789'
  );
  const [fontSize, setFontSize] = useState(26);
  const [loadedState, setLoadedState] = useState<{
    family: string | null;
    error: string | null;
  }>({ family: null, error: null });

  const familyName = useMemo(() => parseFontFamilyFromFilename(fileName), [fileName]);
  const previewFamily = useMemo(
    () => `QLPreview_${familyName.replace(/[^a-zA-Z0-9_]/g, '_')}_${path.length}`,
    [familyName, path.length]
  );

  useEffect(() => {
    let cancelled = false;
    let addedFace: FontFace | null = null;

    if (typeof FontFace === 'undefined' || !content) {
      return;
    }

    const src = content.startsWith('data:')
      ? `url("${content}")`
      : `url("data:${guessMimeType(fileName)};base64,${content}")`;

    const face = new FontFace(previewFamily, src, { display: 'swap' });
    face
      .load()
      .then((loaded) => {
        if (cancelled) return;
        document.fonts.add(loaded);
        addedFace = loaded;
        setLoadedState({ family: previewFamily, error: null });
      })
      .catch(() => {
        if (!cancelled) setLoadedState({ family: null, error: '유효한 폰트 파일 형식이 아닙니다.' });
      });

    return () => {
      cancelled = true;
      if (addedFace) {
        try {
          document.fonts.delete(addedFace);
        } catch {
          // Ignore
        }
      }
    };
  }, [content, fileName, previewFamily]);

  const loadedFamily = loadedState.family === previewFamily ? loadedState.family : null;
  const loadErr = loadedState.error;
  const isAlreadyInstalled = path.startsWith(`${FONTS_DIR}/`);

  const handleInstallToSystem = async () => {
    const copied = await copyNode(path, FONTS_DIR);
    if (copied) {
      notify('폰트 설치 완료', `'${familyName}' 서체가 /Fonts에 추가되어 OS 및 오피스 앱에서 바로 사용할 수 있습니다.`, 'success');
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 14, width: '100%' }}>
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
          <Type size={16} color="var(--accent)" />
          <strong style={{ fontSize: 14 }}>{familyName}</strong>
          <span
            style={{
              fontSize: 10.5,
              fontWeight: 700,
              padding: '2px 7px',
              borderRadius: 6,
              background: 'var(--accent-soft)',
              color: 'var(--accent)',
            }}
          >
            {getExtension(fileName).toUpperCase()}
          </span>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
          <label style={{ display: 'inline-flex', alignItems: 'center', gap: 6, fontSize: 11.5, color: 'var(--text-secondary)' }}>
            <span>{fontSize}px</span>
            <input
              type="range"
              min={14}
              max={54}
              value={fontSize}
              onChange={(e) => setFontSize(Number(e.target.value))}
              style={{ width: 96 }}
            />
          </label>
          {!isAlreadyInstalled && (
            <button
              type="button"
              className="os-btn os-btn-primary"
              style={{ height: 28, fontSize: 11.5 }}
              onClick={() => void handleInstallToSystem()}
            >
              시스템 폰트로 설치
            </button>
          )}
        </div>
      </div>

      <input
        type="text"
        className="os-input"
        value={sampleText}
        onChange={(e) => setSampleText(e.target.value)}
        placeholder="미리보기 문구 입력..."
        style={{ height: 32, fontSize: 12.5 }}
      />

      {loadErr ? (
        <div style={{ color: '#fb7185', fontSize: 12.5 }}>{loadErr}</div>
      ) : (
        <div
          style={{
            padding: 20,
            borderRadius: 12,
            background: 'var(--surface-panel)',
            border: '1px solid var(--border-subtle)',
            fontFamily: loadedFamily ? `"${loadedFamily}", sans-serif` : 'inherit',
            display: 'flex',
            flexDirection: 'column',
            gap: 14,
            minHeight: 220,
          }}
        >
          <div style={{ fontSize, lineHeight: 1.35, wordBreak: 'break-word' }}>{sampleText}</div>
          <div style={{ fontSize: Math.max(14, Math.round(fontSize * 0.65)), opacity: 0.85, lineHeight: 1.5 }}>
            가나다라마바사아자차카타파하 · ABCDEFGHIJKLMNOPQRSTUVWXYZ · abcdefghijklmnopqrstuvwxyz · 0123456789
          </div>
          <div style={{ fontSize: 13, opacity: 0.68, lineHeight: 1.6 }}>
            AetherOS Quick Look 실시간 서체 미리보기입니다. 워드·엑셀·파워포인트·노트·시스템 UI에서 그대로 사용할 수 있습니다.
          </div>
        </div>
      )}
    </div>
  );
}

export function QuickLookModal() {
  const quickLookPath = useSystemStore((s) => s.quickLookPath);
  const openQuickLook = useSystemStore((s) => s.openQuickLook);
  const closeQuickLook = useSystemStore((s) => s.closeQuickLook);
  const openCryptoPrompt = useSystemStore((s) => s.openCryptoPrompt);

  const node = useVfsStore((s) => (quickLookPath ? s.nodes[quickLookPath] : undefined));
  const openNode = useVfsStore((s) => s.openNode);

  const [viewerState, setViewerState] = useState<{
    forPath: string | null;
    mdRawMode: boolean;
    imgZoom: number;
  }>({ forPath: null, mdRawMode: false, imgZoom: 1 });
  const [pdfState, setPdfState] = useState<{ forPath: string | null; url: string | null }>({
    forPath: null,
    url: null,
  });

  const mdRawMode = viewerState.forPath === quickLookPath ? viewerState.mdRawMode : false;
  const imgZoom = viewerState.forPath === quickLookPath ? viewerState.imgZoom : 1;
  const setMdRawMode = (updater: (v: boolean) => boolean) =>
    setViewerState((prev) => ({
      forPath: quickLookPath,
      mdRawMode: updater(prev.forPath === quickLookPath ? prev.mdRawMode : false),
      imgZoom: prev.forPath === quickLookPath ? prev.imgZoom : 1,
    }));
  const setImgZoom = (updater: (z: number) => number) =>
    setViewerState((prev) => ({
      forPath: quickLookPath,
      mdRawMode: prev.forPath === quickLookPath ? prev.mdRawMode : false,
      imgZoom: updater(prev.forPath === quickLookPath ? prev.imgZoom : 1),
    }));

  const ext = node ? getExtension(node.name) : '';
  const isPdf = Boolean(node && (ext === 'pdf' || node.mimeType === 'application/pdf'));
  const isMarkdown = Boolean(node && ['md', 'markdown'].includes(ext));

  // Create/revoke PDF Blob URL safely
  useEffect(() => {
    if (!node || !isPdf || !node.content) {
      return;
    }
    let revoked: string | null = null;
    let active = true;
    const targetPath = node.path;
    if (node.content.startsWith('data:')) {
      fetch(node.content)
        .then((r) => r.blob())
        .then((b) => {
          if (!active) return;
          const url = URL.createObjectURL(new Blob([b], { type: 'application/pdf' }));
          revoked = url;
          setPdfState({ forPath: targetPath, url });
        })
        .catch(() => {
          if (active) setPdfState({ forPath: targetPath, url: null });
        });
    }
    return () => {
      active = false;
      if (revoked) URL.revokeObjectURL(revoked);
    };
  }, [isPdf, node]);

  const pdfUrl =
    node && isPdf
      ? node.content?.startsWith('data:')
        ? pdfState.forPath === node.path
          ? pdfState.url
          : null
        : (node.content ?? null)
      : null;

  // Sibling navigation within the same folder
  const siblings = useMemo(() => {
    if (!node?.parentPath) return [];
    return useVfsStore.getState().listChildren(node.parentPath);
  }, [node?.parentPath]);

  const siblingIdx = node ? siblings.findIndex((s) => s.path === node.path) : -1;
  const stepSibling = (delta: number) => {
    if (siblings.length <= 1 || siblingIdx < 0) return;
    const next = siblings[(siblingIdx + delta + siblings.length) % siblings.length];
    if (next) openQuickLook(next.path);
  };

  // Global Escape / Space / Left / Right keys while Quick Look is open
  useEffect(() => {
    if (!quickLookPath) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && ['INPUT', 'TEXTAREA'].includes(target.tagName);
      if (e.key === 'Escape' || (e.code === 'Space' && !inInput)) {
        e.preventDefault();
        e.stopPropagation();
        closeQuickLook();
      } else if (e.key === 'ArrowLeft' && !inInput) {
        e.preventDefault();
        stepSibling(-1);
      } else if (e.key === 'ArrowRight' && !inInput) {
        e.preventDefault();
        stepSibling(1);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  });

  const mdHtml = useMemo(() => {
    if (!node || !isMarkdown || !node.content) return '';
    return sanitizeMarkdownHtml(String(marked.parse(node.content)));
  }, [isMarkdown, node]);

  const folderChildren = useMemo(() => {
    if (!node || node.type !== 'folder') return [];
    return useVfsStore.getState().listChildren(node.path);
  }, [node]);

  if (!quickLookPath || !node) return null;

  const isBinaryDataUrl = Boolean(node.content?.startsWith('data:'));

  return (
    <div
      id="quicklook-backdrop"
      className="spotlight-backdrop"
      style={{ alignItems: 'center', paddingTop: 0, zIndex: 9960 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) closeQuickLook();
      }}
    >
      <div
        id="quicklook-modal"
        role="dialog"
        aria-label={`Quick Look: ${node.name}`}
        className="os-popover"
        style={{
          width: 'min(820px, calc(100vw - 36px))',
          maxHeight: '86vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          borderRadius: 16,
          boxShadow: '0 26px 72px rgba(0, 0, 0, 0.45)',
        }}
      >
        {/* macOS Sonoma Quick Look HUD Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: 10,
            padding: '10px 14px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--surface-panel)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8, minWidth: 0 }}>
            <button
              type="button"
              className="win-tool-btn"
              onClick={closeQuickLook}
              title="닫기 (Space / Esc)"
            >
              <X size={14} />
            </button>
            <Eye size={14} color="var(--accent)" style={{ flexShrink: 0 }} />
            <span
              style={{
                fontWeight: 700,
                fontSize: 13.5,
                overflow: 'hidden',
                textOverflow: 'ellipsis',
                whiteSpace: 'nowrap',
              }}
            >
              {node.name}
            </span>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)', whiteSpace: 'nowrap' }}>
              {node.type === 'folder' ? '폴더' : formatBytes(node.size)}
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6, flexShrink: 0 }}>
            {siblings.length > 1 && (
              <>
                <button
                  type="button"
                  className="os-btn"
                  style={{ height: 26, padding: '0 7px' }}
                  onClick={() => stepSibling(-1)}
                  title="이전 항목 (←)"
                >
                  <ChevronLeft size={13} />
                </button>
                <button
                  type="button"
                  className="os-btn"
                  style={{ height: 26, padding: '0 7px' }}
                  onClick={() => stepSibling(1)}
                  title="다음 항목 (→)"
                >
                  <ChevronRight size={13} />
                </button>
              </>
            )}

            {isImageNode(node) && (
              <>
                <button
                  type="button"
                  className="os-btn"
                  style={{ height: 26, padding: '0 7px' }}
                  onClick={() => setImgZoom((z) => Math.max(0.5, Number((z - 0.25).toFixed(2))))}
                  title="축소"
                >
                  <ZoomOut size={13} />
                </button>
                <button
                  type="button"
                  className="os-btn"
                  style={{ height: 26, padding: '0 7px' }}
                  onClick={() => setImgZoom((z) => Math.min(3, Number((z + 0.25).toFixed(2))))}
                  title="확대"
                >
                  <ZoomIn size={13} />
                </button>
              </>
            )}

            {isMarkdown && (
              <button
                type="button"
                className="os-btn"
                style={{ height: 26, fontSize: 11.5 }}
                onClick={() => setMdRawMode((v) => !v)}
              >
                {mdRawMode ? <FileText size={12.5} /> : <Code2 size={12.5} />}
                <span>{mdRawMode ? '렌더링 보기' : '원본 보기'}</span>
              </button>
            )}

            <button
              type="button"
              className="os-btn os-btn-primary"
              style={{ height: 26, fontSize: 11.5 }}
              onClick={() => {
                closeQuickLook();
                openNode(node);
              }}
            >
              <ExternalLink size={12.5} />
              <span>앱으로 열기</span>
            </button>
          </div>
        </div>

        {/* Preview Stage */}
        <div
          style={{
            flex: 1,
            overflow: 'auto',
            padding: 18,
            minHeight: 300,
            display: 'flex',
            flexDirection: 'column',
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          {node.type === 'folder' ? (
            <div style={{ width: '100%', maxWidth: 520, display: 'flex', flexDirection: 'column', gap: 12 }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                <Folder size={44} color="#38bdf8" />
                <div>
                  <div style={{ fontSize: 16, fontWeight: 700 }}>{node.name}</div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                    {node.path} · 하위 항목 {folderChildren.length}개
                  </div>
                </div>
              </div>
              {folderChildren.length > 0 && (
                <div
                  style={{
                    borderRadius: 10,
                    border: '1px solid var(--border-subtle)',
                    background: 'var(--surface-panel)',
                    maxHeight: 260,
                    overflowY: 'auto',
                  }}
                >
                  {folderChildren.slice(0, 30).map((child) => (
                    <button
                      key={child.path}
                      type="button"
                      onClick={() => openQuickLook(child.path)}
                      style={{
                        width: '100%',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: 8,
                        padding: '7px 12px',
                        border: 'none',
                        borderBottom: '1px solid var(--border-subtle)',
                        background: 'transparent',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        fontSize: 12.5,
                        textAlign: 'left',
                      }}
                    >
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 8 }}>
                        <VfsNodeGlyph node={child} size={18} />
                        <span>{child.name}</span>
                      </span>
                      <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>
                        {child.type === 'folder' ? '폴더' : formatBytes(child.size)}
                      </span>
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : isEncryptedNode(node) ? (
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12 }}>
              <Lock size={54} color="#fbbf24" />
              <div style={{ fontSize: 15, fontWeight: 700 }}>AES-256-GCM 암호화 파일</div>
              <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', maxWidth: 360, lineHeight: 1.55 }}>
                비밀번호로 보호된 파일입니다. 잠금을 해제하면 원본 내용을 확인할 수 있습니다.
              </div>
              <button
                type="button"
                className="os-btn os-btn-primary"
                onClick={() => {
                  closeQuickLook();
                  openCryptoPrompt({ mode: 'decrypt', targetPath: node.path });
                }}
              >
                <LockOpen size={14} />
                <span>비밀번호로 잠금 해제</span>
              </button>
            </div>
          ) : isImageNode(node) && node.content ? (
            <div style={{ overflow: 'auto', maxWidth: '100%', maxHeight: '64vh', textAlign: 'center' }}>
              <img
                src={node.content}
                alt={node.name}
                style={{
                  maxWidth: '100%',
                  maxHeight: '62vh',
                  borderRadius: 10,
                  objectFit: 'contain',
                  transform: `scale(${imgZoom})`,
                  transformOrigin: 'center center',
                  transition: 'transform 140ms ease',
                  boxShadow: '0 10px 28px rgba(0,0,0,0.28)',
                }}
              />
            </div>
          ) : isAudioOrVideoNode(node) && node.content ? (
            node.mimeType.startsWith('video/') || ['mp4', 'webm', 'mov'].includes(ext) ? (
              <video
                src={node.content}
                controls
                style={{ maxWidth: '100%', maxHeight: '62vh', borderRadius: 10, background: '#000' }}
              />
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, width: '100%', maxWidth: 440 }}>
                <VfsNodeGlyph node={node} size={64} />
                <audio src={node.content} controls style={{ width: '100%' }} />
              </div>
            )
          ) : isPdf && pdfUrl ? (
            <iframe
              src={pdfUrl}
              title={node.name}
              style={{
                width: '100%',
                height: '64vh',
                border: '1px solid var(--border-subtle)',
                borderRadius: 10,
                background: '#fff',
              }}
            />
          ) : is3dModelNode(node) && node.content ? (
            <Suspense
              fallback={
                <div style={{ padding: 30, color: 'var(--text-secondary)', fontSize: 13 }}>
                  3D 엔진 로딩 중...
                </div>
              }
            >
              <QuickLook3DPreview fileName={node.name} content={node.content} />
            </Suspense>
          ) : isFontNode(node) && node.content ? (
            <FontQuickLookPreview fileName={node.name} content={node.content} path={node.path} />
          ) : isMarkdown && !mdRawMode ? (
            <div
              className="md-preview-body"
              style={{
                width: '100%',
                padding: '16px 20px',
                borderRadius: 12,
                background: 'var(--surface-panel)',
                border: '1px solid var(--border-subtle)',
                maxHeight: '62vh',
                overflowY: 'auto',
                lineHeight: 1.7,
                fontSize: 13.5,
              }}
              dangerouslySetInnerHTML={{ __html: mdHtml }}
            />
          ) : !isBinaryDataUrl && node.content !== undefined ? (
            <pre
              style={{
                width: '100%',
                margin: 0,
                padding: 16,
                borderRadius: 12,
                background: 'var(--surface-panel)',
                border: '1px solid var(--border-subtle)',
                maxHeight: '62vh',
                overflow: 'auto',
                fontFamily: 'var(--font-mono)',
                fontSize: 12.2,
                lineHeight: 1.6,
                whiteSpace: 'pre-wrap',
                wordBreak: 'break-word',
              }}
            >
              {node.content.slice(0, 24000)}
              {node.content.length > 24000 ? '\n\n... (미리보기 24,000자 제한 — 앱으로 열어 전체 확인)' : ''}
            </pre>
          ) : (
            <div style={{ textAlign: 'center', display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10 }}>
              <VfsNodeGlyph node={node} size={74} />
              <div style={{ fontSize: 14.5, fontWeight: 700 }}>{node.name}</div>
              <div style={{ fontSize: 12, color: 'var(--text-secondary)' }}>
                {node.mimeType} · {formatBytes(node.size)}
              </div>
              <div style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                전용 앱으로 열어 내용을 확인하거나 편집할 수 있습니다.
              </div>
            </div>
          )}
        </div>

        {/* Footer metadata bar */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '7px 14px',
            borderTop: '1px solid var(--border-subtle)',
            fontSize: 11,
            color: 'var(--text-muted)',
            background: 'var(--surface-panel)',
          }}
        >
          <span>{node.path}</span>
          <span>
            수정됨: {new Date(node.updatedAt).toLocaleString('ko-KR')} · Space / Esc 닫기
          </span>
        </div>
      </div>
    </div>
  );
}
