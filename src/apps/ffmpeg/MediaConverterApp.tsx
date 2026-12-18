import { FFmpeg } from '@ffmpeg/ffmpeg';
import { toBlobURL } from '@ffmpeg/util';
import {
  CheckCircle2,
  Download,
  Film,
  FolderOpen,
  Loader2,
  Play,
  Save,
  Upload,
} from 'lucide-react';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import {
  formatBytes,
  getExtension,
  isAudioOrVideoNode,
  isEncryptedNode,
} from '../../os/vfs/pathUtils';
import { dataUrlToUint8, downloadBytes, uint8ToDataUrl } from '../office/officeUtils';

const CORE_BASE_URL = 'https://cdn.jsdelivr.net/npm/@ffmpeg/core@0.12.10/dist/esm';

type ConvertPreset = 'gif' | 'mp3' | 'trim' | 'mp4' | 'webm' | 'wav';

interface OutputResult {
  bytes: Uint8Array;
  fileName: string;
  mimeType: string;
  url: string;
}

export default function MediaConverterApp() {
  const notify = useSystemStore((s) => s.notify);
  const nodes = useVfsStore((s) => s.nodes);
  const getNode = useVfsStore((s) => s.getNode);
  const writeFile = useVfsStore((s) => s.writeFile);
  const getUniquePath = useVfsStore((s) => s.getUniquePath);

  const ffmpegRef = useRef<FFmpeg | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const [engineState, setEngineState] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [engineError, setEngineError] = useState<string | null>(null);

  const [inputName, setInputName] = useState<string | null>(null);
  const [inputBytes, setInputBytes] = useState<Uint8Array | null>(null);

  const [preset, setPreset] = useState<ConvertPreset>('gif');
  const [gifFps, setGifFps] = useState(12);
  const [gifWidth, setGifWidth] = useState(480);
  const [trimStart, setTrimStart] = useState('00:00:00');
  const [trimDuration, setTrimDuration] = useState('00:00:05');

  const [converting, setConverting] = useState(false);
  const [progress, setProgress] = useState(0);
  const [logs, setLogs] = useState<string[]>([]);
  const [output, setOutput] = useState<OutputResult | null>(null);

  const mediaVfsFiles = useMemo(
    () =>
      Object.values(nodes)
        .filter((n) => n.type === 'file' && !n.path.startsWith('/Trash/') && !isEncryptedNode(n) && isAudioOrVideoNode(n))
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [nodes]
  );

  const appendLog = useCallback((line: string) => {
    setLogs((prev) => [...prev.slice(-80), line]);
  }, []);

  const ensureEngine = useCallback(async (): Promise<FFmpeg | null> => {
    if (ffmpegRef.current && engineState === 'ready') return ffmpegRef.current;
    setEngineState('loading');
    setEngineError(null);
    appendLog('FFmpeg.wasm (싱글 스레드) 엔진 불러오는 중 (~31MB)...');
    try {
      const ffmpeg = new FFmpeg();
      ffmpeg.on('log', ({ message }) => appendLog(message));
      ffmpeg.on('progress', ({ progress: p }) => {
        setProgress(Math.max(0, Math.min(100, Math.round(p * 100))));
      });
      await ffmpeg.load({
        coreURL: await toBlobURL(`${CORE_BASE_URL}/ffmpeg-core.js`, 'text/javascript'),
        wasmURL: await toBlobURL(`${CORE_BASE_URL}/ffmpeg-core.wasm`, 'application/wasm'),
      });
      ffmpegRef.current = ffmpeg;
      setEngineState('ready');
      appendLog('엔진 준비 완료.');
      return ffmpeg;
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'FFmpeg 엔진을 불러올 수 없습니다.';
      setEngineState('error');
      setEngineError(msg);
      appendLog(`오류: ${msg}`);
      return null;
    }
  }, [appendLog, engineState]);

  const handleSelectVfs = useCallback(
    (path: string) => {
      const node = getNode(path);
      if (!node || !node.content) return;
      setInputBytes(dataUrlToUint8(node.content));
      setInputName(node.name);
      if (output) URL.revokeObjectURL(output.url);
      setOutput(null);
      setProgress(0);
    },
    [getNode, output]
  );

  const handleSelectPc = useCallback(
    async (file: File) => {
      const buf = await file.arrayBuffer();
      setInputBytes(new Uint8Array(buf));
      setInputName(file.name);
      if (output) URL.revokeObjectURL(output.url);
      setOutput(null);
      setProgress(0);
    },
    [output]
  );

  const handleConvert = useCallback(async () => {
    if (!inputBytes || !inputName || converting) return;
    setConverting(true);
    setProgress(0);
    if (output) URL.revokeObjectURL(output.url);
    setOutput(null);

    const ffmpeg = await ensureEngine();
    if (!ffmpeg) {
      setConverting(false);
      return;
    }

    const ext = getExtension(inputName) || 'mp4';
    const stem = inputName.replace(/\.[^.]+$/, '') || 'output';
    const inFile = `input.${ext}`;

    let outExt = 'gif';
    let outMime = 'image/gif';
    let args: string[] = [];

    switch (preset) {
      case 'gif':
        outExt = 'gif';
        outMime = 'image/gif';
        args = ['-i', inFile, '-vf', `fps=${gifFps},scale=${gifWidth}:-1:flags=lanczos`, `output.${outExt}`];
        break;
      case 'mp3':
        outExt = 'mp3';
        outMime = 'audio/mpeg';
        args = ['-i', inFile, '-vn', '-q:a', '2', `output.${outExt}`];
        break;
      case 'wav':
        outExt = 'wav';
        outMime = 'audio/wav';
        args = ['-i', inFile, '-vn', `output.${outExt}`];
        break;
      case 'trim':
        outExt = ext;
        outMime = ext === 'webm' ? 'video/webm' : ext === 'mp3' ? 'audio/mpeg' : 'video/mp4';
        args = ['-ss', trimStart, '-i', inFile, '-t', trimDuration, '-c', 'copy', `output.${outExt}`];
        break;
      case 'mp4':
        outExt = 'mp4';
        outMime = 'video/mp4';
        args = ['-i', inFile, '-c:v', 'libx264', '-preset', 'ultrafast', '-c:a', 'aac', `output.${outExt}`];
        break;
      case 'webm':
        outExt = 'webm';
        outMime = 'video/webm';
        args = ['-i', inFile, '-c:v', 'libvpx', '-b:v', '1M', '-c:a', 'libvorbis', `output.${outExt}`];
        break;
    }

    try {
      const copy = new Uint8Array(inputBytes.byteLength);
      copy.set(inputBytes);
      await ffmpeg.writeFile(inFile, copy);
      appendLog(`실행: ffmpeg ${args.join(' ')}`);
      const code = await ffmpeg.exec(args);
      if (code !== 0) throw new Error(`FFmpeg 종료 코드 ${code}`);
      const data = await ffmpeg.readFile(`output.${outExt}`);
      const raw = data instanceof Uint8Array ? data : new TextEncoder().encode(String(data));
      const outCopy = new Uint8Array(raw.byteLength);
      outCopy.set(raw);
      const blobUrl = URL.createObjectURL(new Blob([outCopy], { type: outMime }));
      const outName = `${stem}-${preset}.${outExt}`;
      setOutput({ bytes: outCopy, fileName: outName, mimeType: outMime, url: blobUrl });
      setProgress(100);
      notify('변환 완료', `'${outName}' (${formatBytes(outCopy.byteLength)}) 생성됨`, 'success');
      await ffmpeg.deleteFile(inFile).catch(() => {});
      await ffmpeg.deleteFile(`output.${outExt}`).catch(() => {});
    } catch (err) {
      const msg = err instanceof Error ? err.message : '변환 중 오류가 발생했습니다.';
      notify('변환 실패', msg, 'warning');
      appendLog(`실패: ${msg}`);
    } finally {
      setConverting(false);
    }
  }, [appendLog, converting, ensureEngine, gifFps, gifWidth, inputBytes, inputName, notify, output, preset, trimDuration, trimStart]);

  const handleSaveOutputToVfs = useCallback(async () => {
    if (!output) return;
    try {
      const dir = output.mimeType.startsWith('image/')
        ? '/Pictures'
        : output.mimeType.startsWith('audio/')
          ? '/Music'
          : '/Documents';
      const target = getUniquePath(dir, output.fileName);
      await writeFile(target, uint8ToDataUrl(output.bytes, output.mimeType), output.mimeType);
      notify('VFS 저장 완료', `'${target}'에 저장했습니다.`, 'success');
    } catch (err) {
      notify('저장 실패', err instanceof Error ? err.message : 'VFS 저장 오류', 'warning');
    }
  }, [getUniquePath, notify, output, writeFile]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        background: 'var(--surface-window)',
        color: 'var(--text-primary)',
        overflow: 'hidden',
      }}
    >
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 8,
          padding: '6px 10px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--surface-titlebar)',
          flexShrink: 0,
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          className="os-btn os-btn-primary"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={13} />
          <span>PC 미디어 열기</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept="video/*,audio/*"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) {
              void handleSelectPc(f);
              e.target.value = '';
            }
          }}
        />

        {engineState === 'idle' && (
          <button
            type="button"
            className="os-btn"
            style={{ height: 26, fontSize: 11.5 }}
            onClick={() => void ensureEngine()}
          >
            <Film size={13} />
            <span>WASM 엔진 미리 로드</span>
          </button>
        )}

        <div style={{ flex: 1, textAlign: 'right', fontSize: 11.5, color: 'var(--text-secondary)' }}>
          {engineState === 'loading' && '엔진 로딩 중...'}
          {engineState === 'ready' && (
            <span style={{ color: '#22c55e', display: 'inline-flex', alignItems: 'center', gap: 4 }}>
              <CheckCircle2 size={12} /> FFmpeg.wasm 준비됨 (무서버)
            </span>
          )}
          {engineState === 'idle' && '변환 시 자동으로 FFmpeg.wasm 로드'}
          {engineState === 'error' && <span style={{ color: '#f43f5e' }}>로드 오류</span>}
        </div>
      </div>

      <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
        {/* VFS Media list */}
        <aside
          style={{
            width: 220,
            flexShrink: 0,
            borderRight: '1px solid var(--border-subtle)',
            background: 'var(--surface-sidebar)',
            display: 'flex',
            flexDirection: 'column',
            overflow: 'hidden',
          }}
        >
          <div
            style={{
              padding: '8px 10px',
              borderBottom: '1px solid var(--border-subtle)',
              fontSize: 11.5,
              fontWeight: 600,
              display: 'flex',
              alignItems: 'center',
              gap: 6,
            }}
          >
            <FolderOpen size={13} />
            <span>VFS 미디어 ({mediaVfsFiles.length})</span>
          </div>
          <div style={{ flex: 1, overflowY: 'auto', padding: 6 }}>
            {mediaVfsFiles.length === 0 ? (
              <div style={{ padding: 10, fontSize: 11.5, color: 'var(--text-secondary)', lineHeight: 1.5 }}>
                VFS에 오디오/비디오 파일이 없습니다. 상단 <strong>PC 미디어 열기</strong>로 선택하세요.
              </div>
            ) : (
              mediaVfsFiles.map((n) => (
                <button
                  key={n.path}
                  type="button"
                  onClick={() => handleSelectVfs(n.path)}
                  style={{
                    width: '100%',
                    textAlign: 'left',
                    padding: '7px 8px',
                    borderRadius: 6,
                    border: 'none',
                    background: inputName === n.name ? 'var(--accent-soft)' : 'transparent',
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

        {/* Main converter workspace */}
        <div style={{ flex: 1, minWidth: 0, overflowY: 'auto', padding: 16, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {engineError && (
            <div style={{ padding: 10, borderRadius: 8, background: 'rgba(244,63,94,0.12)', color: '#fda4af', fontSize: 12 }}>
              {engineError}
            </div>
          )}

          <div
            style={{
              padding: 14,
              borderRadius: 10,
              border: '1px solid var(--border-subtle)',
              background: 'var(--surface-panel)',
              display: 'flex',
              flexDirection: 'column',
              gap: 10,
            }}
          >
            <div style={{ fontSize: 12.5, fontWeight: 600 }}>
              1. 입력 파일:{' '}
              <span style={{ color: 'var(--accent-text)' }}>
                {inputName ? `${inputName} (${formatBytes(inputBytes?.byteLength ?? 0)})` : '선택되지 않음'}
              </span>
            </div>

            <div style={{ display: 'flex', alignItems: 'center', gap: 8, flexWrap: 'wrap' }}>
              <span style={{ fontSize: 12, color: 'var(--text-secondary)' }}>2. 변환 작업:</span>
              <select
                className="os-input"
                style={{ height: 30, fontSize: 12 }}
                value={preset}
                onChange={(e) => setPreset(e.target.value as ConvertPreset)}
              >
                <option value="gif">동영상 → GIF 애니메이션</option>
                <option value="mp3">오디오 추출 (MP3)</option>
                <option value="wav">오디오 변환 (WAV)</option>
                <option value="trim">구간 자르기 (무손실 복사)</option>
                <option value="mp4">MP4 (H.264) 변환</option>
                <option value="webm">WebM 변환</option>
              </select>

              {preset === 'gif' && (
                <>
                  <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 4 }}>
                    FPS
                    <input
                      type="number"
                      className="os-input"
                      style={{ width: 60, height: 28, fontSize: 12 }}
                      min={1}
                      max={30}
                      value={gifFps}
                      onChange={(e) => setGifFps(Number(e.target.value) || 12)}
                    />
                  </label>
                  <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 4 }}>
                    너비(px)
                    <input
                      type="number"
                      className="os-input"
                      style={{ width: 76, height: 28, fontSize: 12 }}
                      min={120}
                      max={1280}
                      value={gifWidth}
                      onChange={(e) => setGifWidth(Number(e.target.value) || 480)}
                    />
                  </label>
                </>
              )}

              {preset === 'trim' && (
                <>
                  <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 4 }}>
                    시작
                    <input
                      type="text"
                      className="os-input"
                      style={{ width: 84, height: 28, fontSize: 12 }}
                      value={trimStart}
                      onChange={(e) => setTrimStart(e.target.value)}
                    />
                  </label>
                  <label style={{ fontSize: 11.5, display: 'flex', alignItems: 'center', gap: 4 }}>
                    길이
                    <input
                      type="text"
                      className="os-input"
                      style={{ width: 84, height: 28, fontSize: 12 }}
                      value={trimDuration}
                      onChange={(e) => setTrimDuration(e.target.value)}
                    />
                  </label>
                </>
              )}

              <button
                type="button"
                className="os-btn os-btn-primary"
                style={{ height: 30, fontSize: 12, marginLeft: 'auto' }}
                disabled={!inputBytes || converting}
                onClick={() => void handleConvert()}
              >
                {converting ? <Loader2 size={13} className="spin" /> : <Play size={13} />}
                <span>{converting ? `변환 중 (${progress}%)` : '변환 시작'}</span>
              </button>
            </div>

            {(converting || progress > 0) && (
              <div style={{ width: '100%', height: 6, borderRadius: 99, background: 'var(--surface-input)', overflow: 'hidden' }}>
                <div
                  style={{
                    width: `${progress}%`,
                    height: '100%',
                    background: 'var(--accent-hover)',
                    transition: 'width 0.2s ease',
                  }}
                />
              </div>
            )}
          </div>

          {output && (
            <div
              style={{
                padding: 14,
                borderRadius: 10,
                border: '1px solid rgba(34,197,94,0.35)',
                background: 'rgba(22,163,74,0.08)',
                display: 'flex',
                flexDirection: 'column',
                gap: 10,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', flexWrap: 'wrap', gap: 8 }}>
                <strong style={{ fontSize: 12.5 }}>
                  결과: {output.fileName} ({formatBytes(output.bytes.byteLength)})
                </strong>
                <div style={{ display: 'flex', gap: 6 }}>
                  <button type="button" className="os-btn os-btn-primary" style={{ height: 26, fontSize: 11.5 }} onClick={() => void handleSaveOutputToVfs()}>
                    <Save size={13} />
                    <span>VFS 저장</span>
                  </button>
                  <button
                    type="button"
                    className="os-btn"
                    style={{ height: 26, fontSize: 11.5 }}
                    onClick={() => downloadBytes(output.bytes, output.fileName, output.mimeType)}
                  >
                    <Download size={13} />
                    <span>다운로드</span>
                  </button>
                </div>
              </div>
              {output.mimeType.startsWith('image/') && (
                <img src={output.url} alt={output.fileName} style={{ maxWidth: '100%', maxHeight: 260, objectFit: 'contain', borderRadius: 6 }} />
              )}
              {output.mimeType.startsWith('video/') && (
                <video src={output.url} controls style={{ maxWidth: '100%', maxHeight: 260, borderRadius: 6 }} />
              )}
              {output.mimeType.startsWith('audio/') && (
                <audio src={output.url} controls style={{ width: '100%' }} />
              )}
            </div>
          )}

          <div
            style={{
              flex: 1,
              minHeight: 120,
              borderRadius: 8,
              border: '1px solid var(--border-subtle)',
              background: '#0b0f17',
              color: '#94a3b8',
              fontFamily: 'var(--font-mono)',
              fontSize: 11,
              padding: 10,
              overflowY: 'auto',
              whiteSpace: 'pre-wrap',
            }}
          >
            {logs.length === 0 ? 'FFmpeg 로그가 여기에 표시됩니다.' : logs.join('\n')}
          </div>
        </div>
      </div>
    </div>
  );
}
