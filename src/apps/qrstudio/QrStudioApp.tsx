import jsQR from 'jsqr';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  FolderOpen,
  QrCode,
  Save,
  ScanLine,
  Upload,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { isImageNode } from '../../os/vfs/pathUtils';

type QrMode = 'generate' | 'decode';
type QrTemplateType = 'text' | 'wifi' | 'email' | 'vcard';
type EcLevel = 'L' | 'M' | 'Q' | 'H';

function parseWifiPayload(raw: string): { ssid: string; password: string; security: string } | null {
  if (!raw.startsWith('WIFI:')) return null;
  const ssid = raw.match(/S:([^;]*)/)?.[1] ?? '';
  const password = raw.match(/P:([^;]*)/)?.[1] ?? '';
  const security = raw.match(/T:([^;]*)/)?.[1] ?? 'WPA';
  return { ssid, password, security };
}

export default function QrStudioApp() {
  const notify = useSystemStore((s) => s.notify);
  const nodes = useVfsStore((s) => s.nodes);
  const writeFile = useVfsStore((s) => s.writeFile);
  const getUniquePath = useVfsStore((s) => s.getUniquePath);

  const [mode, setMode] = useState<QrMode>('generate');

  // Generator state
  const [tplType, setTplType] = useState<QrTemplateType>('text');
  const [rawText, setRawText] = useState('https://dksdlfud.github.io/aether-os/');
  const [wifiSsid, setWifiSsid] = useState('MyHomeWiFi');
  const [wifiPass, setWifiPass] = useState('');
  const [wifiSec, setWifiSec] = useState<'WPA' | 'WEP' | 'nopass'>('WPA');
  const [emailTo, setEmailTo] = useState('user@example.com');
  const [emailSub, setEmailSub] = useState('');
  const [vcName, setVcName] = useState('홍길동');
  const [vcPhone, setVcPhone] = useState('010-1234-5678');
  const [vcEmail, setVcEmail] = useState('hong@example.com');

  const [ecLevel, setEcLevel] = useState<EcLevel>('M');
  const [qrSize, setQrSize] = useState(320);
  const [fgColor, setFgColor] = useState('#111827');
  const [bgColor, setBgColor] = useState('#ffffff');
  const [margin, setMargin] = useState(2);
  const [qrSvg, setQrSvg] = useState('');
  const [copiedSvg, setCopiedSvg] = useState(false);

  const previewCanvasRef = useRef<HTMLCanvasElement>(null);

  // Decoder state
  const decodeFileInputRef = useRef<HTMLInputElement>(null);
  const decodeCanvasRef = useRef<HTMLCanvasElement>(null);
  const [decodedText, setDecodedText] = useState<string | null>(null);
  const [decodeStatus, setDecodeStatus] = useState<string>('QR 이미지를 업로드하거나 VFS에서 선택하세요.');
  const [decodeImageUrl, setDecodeImageUrl] = useState<string | null>(null);
  const [copiedDecode, setCopiedDecode] = useState(false);

  const vfsImages = useMemo(
    () =>
      Object.values(nodes)
        .filter((n) => !n.path.startsWith('/Trash/') && isImageNode(n))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [nodes]
  );

  const encodedPayload = useMemo(() => {
    if (tplType === 'wifi') {
      return `WIFI:T:${wifiSec};S:${wifiSsid};P:${wifiPass};;`;
    }
    if (tplType === 'email') {
      const q = emailSub ? `?subject=${encodeURIComponent(emailSub)}` : '';
      return `mailto:${emailTo}${q}`;
    }
    if (tplType === 'vcard') {
      return `BEGIN:VCARD\nVERSION:3.0\nFN:${vcName}\nTEL:${vcPhone}\nEMAIL:${vcEmail}\nEND:VCARD`;
    }
    return rawText;
  }, [emailSub, emailTo, rawText, tplType, vcEmail, vcName, vcPhone, wifiPass, wifiSec, wifiSsid]);

  // Render QR code to canvas & SVG string whenever options change
  useEffect(() => {
    if (mode !== 'generate') return;
    const canvas = previewCanvasRef.current;
    const payload = encodedPayload.trim() || ' ';
    const opts = {
      errorCorrectionLevel: ecLevel,
      width: qrSize,
      margin,
      color: { dark: fgColor, light: bgColor },
    };

    if (canvas) {
      void QRCode.toCanvas(canvas, payload, opts).catch(() => {});
    }
    void QRCode.toString(payload, { ...opts, type: 'svg' })
      .then((svg) => setQrSvg(svg))
      .catch(() => setQrSvg(''));
  }, [bgColor, ecLevel, encodedPayload, fgColor, margin, mode, qrSize]);

  const handleSavePngVfs = async () => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const dataUrl = canvas.toDataURL('image/png');
    const path = getUniquePath('/Pictures', `qrcode-${Date.now().toString().slice(-5)}.png`);
    await writeFile(path, dataUrl, 'image/png');
    notify('QR PNG 저장됨', `'${path}'에 저장했습니다.`, 'success');
  };

  const handleSaveSvgVfs = async () => {
    if (!qrSvg) return;
    const path = getUniquePath('/Pictures', `qrcode-${Date.now().toString().slice(-5)}.svg`);
    await writeFile(path, qrSvg, 'image/svg+xml');
    notify('QR SVG 저장됨', `'${path}'에 벡터 SVG로 저장했습니다.`, 'success');
  };

  const handleDownloadPng = () => {
    const canvas = previewCanvasRef.current;
    if (!canvas) return;
    const a = document.createElement('a');
    a.href = canvas.toDataURL('image/png');
    a.download = `qrcode-${Date.now().toString().slice(-4)}.png`;
    a.click();
  };

  const handleCopySvg = async () => {
    if (!qrSvg) return;
    await navigator.clipboard.writeText(qrSvg);
    setCopiedSvg(true);
    setTimeout(() => setCopiedSvg(false), 1600);
  };

  /* ------------------ QR Decoding ------------------ */
  const decodeFromImageUrl = (url: string, sourceName: string) => {
    setDecodeImageUrl(url);
    setDecodeStatus(`'${sourceName}' 분석 중...`);
    setDecodedText(null);

    const img = new Image();
    img.crossOrigin = 'anonymous';
    img.onload = () => {
      const canvas = decodeCanvasRef.current;
      if (!canvas) return;
      const maxDim = 900;
      const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
      const w = Math.max(1, Math.round(img.width * scale));
      const h = Math.max(1, Math.round(img.height * scale));
      canvas.width = w;
      canvas.height = h;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.drawImage(img, 0, 0, w, h);

      const imageData = ctx.getImageData(0, 0, w, h);
      const code = jsQR(imageData.data, w, h, { inversionAttempts: 'attemptBoth' });

      if (code) {
        // Highlight detected QR polygon
        const loc = code.location;
        ctx.strokeStyle = '#30d158';
        ctx.lineWidth = Math.max(3, Math.round(w / 120));
        ctx.beginPath();
        ctx.moveTo(loc.topLeftCorner.x, loc.topLeftCorner.y);
        ctx.lineTo(loc.topRightCorner.x, loc.topRightCorner.y);
        ctx.lineTo(loc.bottomRightCorner.x, loc.bottomRightCorner.y);
        ctx.lineTo(loc.bottomLeftCorner.x, loc.bottomLeftCorner.y);
        ctx.closePath();
        ctx.stroke();

        setDecodedText(code.data);
        setDecodeStatus('QR 코드를 성공적으로 해독했습니다.');
      } else {
        setDecodedText(null);
        setDecodeStatus('이미지에서 QR 코드를 찾지 못했습니다.');
      }
    };
    img.onerror = () => {
      setDecodeStatus('이미지를 불러올 수 없습니다.');
    };
    img.src = url;
  };

  const handleDecodeFile = (file: File) => {
    const reader = new FileReader();
    reader.onload = () => {
      decodeFromImageUrl(String(reader.result), file.name);
    };
    reader.readAsDataURL(file);
  };

  const wifiDecoded = decodedText ? parseWifiPayload(decodedText) : null;
  const isDecodedUrl = decodedText ? /^https?:\/\//i.test(decodedText) : false;

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', overflow: 'hidden' }}>
      {/* Top macOS Segmented Mode Switcher */}
      <div className="sci-calc-topbar">
        <div className="sci-calc-segmented" role="tablist">
          <button
            type="button"
            role="tab"
            id="qr-tab-generate"
            aria-selected={mode === 'generate'}
            className={`sci-seg-btn ${mode === 'generate' ? 'is-active' : ''}`}
            onClick={() => setMode('generate')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <QrCode size={13} />
              QR 생성
            </span>
          </button>
          <button
            type="button"
            role="tab"
            id="qr-tab-decode"
            aria-selected={mode === 'decode'}
            className={`sci-seg-btn ${mode === 'decode' ? 'is-active' : ''}`}
            onClick={() => setMode('decode')}
          >
            <span style={{ display: 'inline-flex', alignItems: 'center', gap: 5 }}>
              <ScanLine size={13} />
              QR 이미지 해독
            </span>
          </button>
        </div>

        <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>
          100% 로컬 처리 · PNG/SVG 지원
        </span>
      </div>

      {/* ================================================================
          TAB 1: QR GENERATOR
         ================================================================ */}
      {mode === 'generate' && (
        <div
          style={{
            flex: 1,
            display: 'grid',
            gridTemplateColumns: 'minmax(0, 1.15fr) minmax(260px, 0.85fr)',
            gap: 16,
            padding: 16,
            overflowY: 'auto',
          }}
        >
          {/* Left Form */}
          <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
            <div style={{ display: 'flex', gap: 6, flexWrap: 'wrap' }}>
              {(
                [
                  ['text', 'URL / 텍스트'],
                  ['wifi', 'Wi-Fi 접속'],
                  ['email', '이메일'],
                  ['vcard', '연락처 (vCard)'],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  className={`sci-pill-btn ${tplType === id ? 'is-accent' : ''}`}
                  onClick={() => setTplType(id)}
                >
                  {label}
                </button>
              ))}
            </div>

            {tplType === 'text' && (
              <label className="sci-field">
                <span>URL 또는 텍스트 내용</span>
                <textarea
                  id="qr-input-text"
                  className="os-input"
                  rows={4}
                  style={{ resize: 'vertical', padding: '8px 10px', userSelect: 'text' }}
                  value={rawText}
                  onChange={(e) => setRawText(e.target.value)}
                  placeholder="https://..."
                />
              </label>
            )}

            {tplType === 'wifi' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label className="sci-field">
                  <span>네트워크 이름 (SSID)</span>
                  <input className="os-input" value={wifiSsid} onChange={(e) => setWifiSsid(e.target.value)} />
                </label>
                <label className="sci-field">
                  <span>비밀번호</span>
                  <input className="os-input" value={wifiPass} onChange={(e) => setWifiPass(e.target.value)} />
                </label>
                <label className="sci-field">
                  <span>보안 방식</span>
                  <select
                    className="os-input"
                    value={wifiSec}
                    onChange={(e) => setWifiSec(e.target.value as 'WPA' | 'WEP' | 'nopass')}
                  >
                    <option value="WPA">WPA / WPA2 / WPA3</option>
                    <option value="WEP">WEP</option>
                    <option value="nopass">암호 없음</option>
                  </select>
                </label>
              </div>
            )}

            {tplType === 'email' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label className="sci-field">
                  <span>받는 사람 이메일</span>
                  <input className="os-input" value={emailTo} onChange={(e) => setEmailTo(e.target.value)} />
                </label>
                <label className="sci-field">
                  <span>제목 (선택)</span>
                  <input className="os-input" value={emailSub} onChange={(e) => setEmailSub(e.target.value)} />
                </label>
              </div>
            )}

            {tplType === 'vcard' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <label className="sci-field">
                  <span>이름</span>
                  <input className="os-input" value={vcName} onChange={(e) => setVcName(e.target.value)} />
                </label>
                <label className="sci-field">
                  <span>전화번호</span>
                  <input className="os-input" value={vcPhone} onChange={(e) => setVcPhone(e.target.value)} />
                </label>
                <label className="sci-field">
                  <span>이메일</span>
                  <input className="os-input" value={vcEmail} onChange={(e) => setVcEmail(e.target.value)} />
                </label>
              </div>
            )}

            {/* Styling Options */}
            <div
              style={{
                padding: 12,
                borderRadius: 10,
                background: 'var(--surface-card)',
                border: '1px solid var(--border-subtle)',
                display: 'grid',
                gridTemplateColumns: 'repeat(2, minmax(0, 1fr))',
                gap: 10,
              }}
            >
              <label className="sci-field">
                <span>오류 복원 등급</span>
                <select
                  className="os-input"
                  value={ecLevel}
                  onChange={(e) => setEcLevel(e.target.value as EcLevel)}
                >
                  <option value="L">L (7% — 단순)</option>
                  <option value="M">M (15% — 표준)</option>
                  <option value="Q">Q (25% — 높음)</option>
                  <option value="H">H (30% — 최고)</option>
                </select>
              </label>

              <label className="sci-field">
                <span>해상도 ({qrSize}px)</span>
                <select
                  className="os-input"
                  value={qrSize}
                  onChange={(e) => setQrSize(Number(e.target.value))}
                >
                  <option value={256}>256 × 256</option>
                  <option value={320}>320 × 320</option>
                  <option value={512}>512 × 512</option>
                  <option value={1024}>1024 × 1024</option>
                </select>
              </label>

              <label className="sci-field">
                <span>전경색</span>
                <input
                  type="color"
                  value={fgColor}
                  onChange={(e) => setFgColor(e.target.value)}
                  style={{ width: '100%', height: 30, border: 'none', borderRadius: 6, cursor: 'pointer' }}
                />
              </label>

              <label className="sci-field">
                <span>배경색</span>
                <input
                  type="color"
                  value={bgColor}
                  onChange={(e) => setBgColor(e.target.value)}
                  style={{ width: '100%', height: 30, border: 'none', borderRadius: 6, cursor: 'pointer' }}
                />
              </label>

              <label className="sci-field" style={{ gridColumn: 'span 2' }}>
                <span>여백 (Margin: {margin})</span>
                <input
                  type="range"
                  min={0}
                  max={6}
                  value={margin}
                  onChange={(e) => setMargin(Number(e.target.value))}
                />
              </label>
            </div>
          </div>

          {/* Right Live Preview & Actions */}
          <div
            style={{
              display: 'flex',
              flexDirection: 'column',
              alignItems: 'center',
              justifyContent: 'center',
              gap: 12,
              padding: 16,
              borderRadius: 12,
              background: 'var(--surface-card)',
              border: '1px solid var(--border-subtle)',
            }}
          >
            <div
              style={{
                padding: 12,
                borderRadius: 12,
                background: bgColor,
                boxShadow: '0 8px 24px rgba(0,0,0,0.22)',
              }}
            >
              <canvas
                ref={previewCanvasRef}
                id="qr-preview-canvas"
                style={{ width: 220, height: 220, display: 'block', imageRendering: 'pixelated' }}
              />
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8, width: '100%' }}>
              <button
                type="button"
                id="qr-btn-save-vfs"
                className="os-btn os-btn-primary"
                onClick={() => void handleSavePngVfs()}
              >
                <Save size={13} />
                <span>PNG VFS 저장</span>
              </button>
              <button type="button" className="os-btn" onClick={() => void handleSaveSvgVfs()}>
                <Save size={13} />
                <span>SVG VFS 저장</span>
              </button>
              <button type="button" className="os-btn" onClick={handleDownloadPng}>
                <Download size={13} />
                <span>PNG 다운로드</span>
              </button>
              <button type="button" className="os-btn" onClick={() => void handleCopySvg()}>
                {copiedSvg ? <Check size={13} /> : <Copy size={13} />}
                <span>{copiedSvg ? 'SVG 복사됨' : 'SVG 복사'}</span>
              </button>
            </div>
          </div>
        </div>
      )}

      {/* ================================================================
          TAB 2: QR IMAGE DECODER
         ================================================================ */}
      {mode === 'decode' && (
        <div style={{ flex: 1, display: 'flex', minHeight: 0, overflow: 'hidden' }}>
          {/* VFS Image Picker Sidebar */}
          <aside className="py-nb-sidebar">
            <div className="py-side-title">
              <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                <FolderOpen size={12} />
                VFS 이미지 ({vfsImages.length})
              </span>
            </div>
            {vfsImages.length === 0 ? (
              <div className="py-side-empty">
                VFS에 이미지가 없습니다. QR 생성 탭에서 PNG VFS 저장 후 바로 테스트해 보세요!
              </div>
            ) : (
              vfsImages.map((img) => (
                <button
                  key={img.path}
                  type="button"
                  className="py-side-item"
                  onClick={() => img.content && decodeFromImageUrl(img.content, img.name)}
                >
                  <span className="py-side-name">{img.name}</span>
                  <span className="py-side-meta">{img.parentPath}</span>
                </button>
              ))
            )}
          </aside>

          {/* Decoder Workspace */}
          <div
            style={{
              flex: 1,
              padding: 16,
              overflowY: 'auto',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
            onDragOver={(e) => e.preventDefault()}
            onDrop={(e) => {
              e.preventDefault();
              const f = e.dataTransfer.files?.[0];
              if (f) handleDecodeFile(f);
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 10 }}>
              <span style={{ fontSize: 12.5, color: 'var(--text-secondary)' }}>{decodeStatus}</span>
              <button
                type="button"
                className="os-btn os-btn-primary"
                onClick={() => decodeFileInputRef.current?.click()}
              >
                <Upload size={13} />
                <span>이미지 파일 선택</span>
              </button>
              <input
                ref={decodeFileInputRef}
                type="file"
                accept="image/*"
                style={{ display: 'none' }}
                onChange={(e) => {
                  const f = e.target.files?.[0];
                  if (f) handleDecodeFile(f);
                  e.target.value = '';
                }}
              />
            </div>

            <div
              style={{
                flex: 1,
                minHeight: 200,
                borderRadius: 10,
                background: 'var(--surface-card)',
                border: '1px dashed var(--border-strong)',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                padding: 12,
                overflow: 'hidden',
              }}
            >
              <canvas
                ref={decodeCanvasRef}
                style={{
                  maxWidth: '100%',
                  maxHeight: 280,
                  display: decodeImageUrl ? 'block' : 'none',
                  borderRadius: 8,
                }}
              />
              {!decodeImageUrl && (
                <div style={{ textAlign: 'center', color: 'var(--text-muted)', fontSize: 12.5 }}>
                  QR 코드 이미지를 여기에 끌어다 놓거나 왼쪽 VFS 이미지 목록에서 선택하세요.
                </div>
              )}
            </div>

            {decodedText && (
              <div
                id="qr-decoded-result"
                style={{
                  padding: 12,
                  borderRadius: 10,
                  background: 'var(--surface-card)',
                  border: '1px solid var(--accent)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: 8,
                }}
              >
                <div style={{ fontSize: 11, fontWeight: 700, color: 'var(--accent)' }}>해독 결과</div>
                {wifiDecoded ? (
                  <div style={{ fontSize: 13, display: 'flex', flexDirection: 'column', gap: 2 }}>
                    <div>
                      <strong>Wi-Fi SSID:</strong> {wifiDecoded.ssid}
                    </div>
                    <div>
                      <strong>비밀번호:</strong> {wifiDecoded.password || '(없음)'} ({wifiDecoded.security})
                    </div>
                  </div>
                ) : (
                  <pre
                    style={{
                      margin: 0,
                      fontFamily: 'var(--font-mono)',
                      fontSize: 13,
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-all',
                      userSelect: 'text',
                    }}
                  >
                    {decodedText}
                  </pre>
                )}

                <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
                  <button
                    type="button"
                    className="os-btn os-btn-primary"
                    onClick={async () => {
                      await navigator.clipboard.writeText(decodedText);
                      setCopiedDecode(true);
                      setTimeout(() => setCopiedDecode(false), 1500);
                    }}
                  >
                    {copiedDecode ? <Check size={13} /> : <Copy size={13} />}
                    <span>{copiedDecode ? '복사됨' : '결과 복사'}</span>
                  </button>
                  {isDecodedUrl && (
                    <a
                      href={decodedText}
                      target="_blank"
                      rel="noreferrer"
                      className="os-btn"
                      style={{ textDecoration: 'none' }}
                    >
                      <ExternalLink size={13} />
                      <span>링크 열기</span>
                    </a>
                  )}
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
