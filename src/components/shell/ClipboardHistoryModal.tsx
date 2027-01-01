import {
  Calculator,
  Check,
  Clipboard,
  ClipboardPaste,
  Code2,
  Copy,
  FileText,
  Link2,
  Pin,
  PinOff,
  Search,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import type { ClipboardEntryKind, ClipboardHistoryEntry } from '../../os/types';

type FilterTab = 'all' | 'pinned' | ClipboardEntryKind;

function formatRelativeTime(ts: number): string {
  const diffSec = Math.max(0, Math.floor((Date.now() - ts) / 1000));
  if (diffSec < 15) return '방금 전';
  if (diffSec < 60) return `${diffSec}초 전`;
  const diffMin = Math.floor(diffSec / 60);
  if (diffMin < 60) return `${diffMin}분 전`;
  const diffHr = Math.floor(diffMin / 60);
  if (diffHr < 24) return `${diffHr}시간 전`;
  return new Date(ts).toLocaleDateString('ko-KR', { month: 'short', day: 'numeric' });
}

function KindIcon({ kind }: { kind: ClipboardEntryKind }) {
  switch (kind) {
    case 'code':
      return <Code2 size={14} color="#38bdf8" />;
    case 'link':
      return <Link2 size={14} color="#34d399" />;
    case 'math':
      return <Calculator size={14} color="#ff9f0a" />;
    default:
      return <FileText size={14} color="var(--text-secondary)" />;
  }
}

export function ClipboardHistoryModal() {
  const clipboardOpen = useSystemStore((s) => s.clipboardOpen);
  const setClipboardOpen = useSystemStore((s) => s.setClipboardOpen);
  const clipboardHistory = useSystemStore((s) => s.clipboardHistory);
  const recordClipboardText = useSystemStore((s) => s.recordClipboardText);
  const togglePinClipboard = useSystemStore((s) => s.togglePinClipboard);
  const deleteClipboardEntry = useSystemStore((s) => s.deleteClipboardEntry);
  const clearUnpinnedClipboard = useSystemStore((s) => s.clearUnpinnedClipboard);
  const notify = useSystemStore((s) => s.notify);

  const [query, setQuery] = useState('');
  const [filterTab, setFilterTab] = useState<FilterTab>('all');
  const [selectedIdx, setSelectedIdx] = useState(0);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = clipboardHistory.filter((item) => {
      if (filterTab === 'pinned' && !item.pinned) return false;
      if (filterTab !== 'all' && filterTab !== 'pinned' && item.kind !== filterTab) return false;
      if (!q) return true;
      return (
        item.text.toLowerCase().includes(q) ||
        (item.source && item.source.toLowerCase().includes(q))
      );
    });
    return [...list].sort((a, b) => {
      if (Boolean(a.pinned) !== Boolean(b.pinned)) return a.pinned ? -1 : 1;
      return b.copiedAt - a.copiedAt;
    });
  }, [clipboardHistory, filterTab, query]);

  const safeIdx = Math.min(selectedIdx, Math.max(0, filtered.length - 1));
  const activeEntry = filtered[safeIdx] ?? null;

  const copyEntry = async (entry: ClipboardHistoryEntry) => {
    try {
      await navigator.clipboard?.writeText(entry.text);
      setCopiedId(entry.id);
      notify('클립보드에 복사됨', '선택한 히스토리 항목을 다시 복사했습니다.', 'success');
      setTimeout(() => {
        setCopiedId((cur) => (cur === entry.id ? null : cur));
        setClipboardOpen(false);
      }, 180);
    } catch {
      notify('복사 실패', '브라우저 클립보드 권한을 확인해 주세요.', 'warning');
    }
  };

  const handleReadSystemClipboard = async () => {
    try {
      const text = await navigator.clipboard?.readText();
      if (text && text.trim()) {
        recordClipboardText(text, '시스템 클립보드');
        notify('클립보드 가져오기 완료', '현재 시스템 클립보드 내용을 히스토리에 기록했습니다.', 'success');
      } else {
        notify('비어 있음', '시스템 클립보드에 텍스트가 없습니다.', 'info');
      }
    } catch {
      notify('권한 필요', '브라우저에서 클립보드 읽기 권한을 허용해 주세요.', 'warning');
    }
  };

  useEffect(() => {
    if (!clipboardOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        setClipboardOpen(false);
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIdx((i) => (filtered.length ? (i + 1) % filtered.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIdx((i) =>
          filtered.length ? (i - 1 + filtered.length) % filtered.length : 0
        );
      } else if (e.key === 'Enter' && activeEntry) {
        e.preventDefault();
        void copyEntry(activeEntry);
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  if (!clipboardOpen) return null;

  return (
    <div
      id="clipboard-history-backdrop"
      className="spotlight-backdrop"
      style={{ alignItems: 'flex-start', paddingTop: '8vh', zIndex: 9940 }}
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setClipboardOpen(false);
      }}
    >
      <div
        id="clipboard-history-modal"
        role="dialog"
        aria-label="클립보드 히스토리 매니저"
        className="os-popover"
        style={{
          width: 'min(640px, calc(100vw - 28px))',
          maxHeight: '78vh',
          display: 'flex',
          flexDirection: 'column',
          overflow: 'hidden',
          borderRadius: 16,
          boxShadow: '0 24px 64px rgba(0, 0, 0, 0.42)',
        }}
      >
        {/* Header */}
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            padding: '12px 14px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--surface-panel)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            <Clipboard size={16} color="var(--accent)" />
            <span style={{ fontWeight: 700, fontSize: 14 }}>클립보드 히스토리</span>
            <span style={{ fontSize: 11.5, color: 'var(--text-muted)' }}>
              {clipboardHistory.length} / 50
            </span>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <button
              type="button"
              className="os-btn"
              style={{ height: 26, fontSize: 11.5 }}
              onClick={() => void handleReadSystemClipboard()}
              title="현재 브라우저 클립보드 텍스트 수동 가져오기"
            >
              <ClipboardPaste size={12.5} />
              <span>클립보드 가져오기</span>
            </button>
            <button
              type="button"
              className="os-btn"
              style={{ height: 26, fontSize: 11.5 }}
              onClick={() => {
                clearUnpinnedClipboard();
                notify('히스토리 정리됨', '고정된 항목을 제외한 기록을 비웠습니다.', 'info');
              }}
            >
              <Trash2 size={12} />
              <span>비우기</span>
            </button>
            <button
              type="button"
              className="win-tool-btn"
              onClick={() => setClipboardOpen(false)}
              title="닫기 (Esc)"
            >
              <X size={14} />
            </button>
          </div>
        </div>

        {/* Search + Filter Pills */}
        <div
          style={{
            padding: '10px 14px',
            borderBottom: '1px solid var(--border-subtle)',
            display: 'flex',
            flexDirection: 'column',
            gap: 8,
          }}
        >
          <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
            <Search
              size={14}
              style={{ position: 'absolute', left: 10, opacity: 0.55, pointerEvents: 'none' }}
            />
            <input
              autoFocus
              id="clipboard-search-input"
              className="os-input"
              style={{ width: '100%', height: 32, paddingLeft: 30, fontSize: 12.5 }}
              placeholder="복사한 텍스트, 코드, 링크, 수식 검색... (Enter로 재복사)"
              value={query}
              onChange={(e) => {
                setQuery(e.target.value);
                setSelectedIdx(0);
              }}
            />
          </div>

          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 5 }}>
            {(
              [
                ['all', '전체'],
                ['pinned', '고정됨'],
                ['code', '코드'],
                ['math', '수식'],
                ['link', '링크'],
                ['text', '텍스트'],
              ] as const
            ).map(([id, label]) => (
              <button
                key={id}
                type="button"
                className={`os-btn ${filterTab === id ? 'os-btn-primary' : ''}`}
                style={{ height: 24, fontSize: 11, padding: '0 9px' }}
                onClick={() => {
                  setFilterTab(id);
                  setSelectedIdx(0);
                }}
              >
                {label}
              </button>
            ))}
          </div>
        </div>

        {/* History List */}
        <div
          style={{
            flex: 1,
            overflowY: 'auto',
            padding: '10px 12px',
            display: 'flex',
            flexDirection: 'column',
            gap: 7,
            minHeight: 240,
          }}
        >
          {filtered.length === 0 ? (
            <div
              style={{
                margin: 'auto',
                textAlign: 'center',
                color: 'var(--text-muted)',
                fontSize: 12.5,
                padding: '32px 16px',
                lineHeight: 1.65,
              }}
            >
              {clipboardHistory.length === 0
                ? 'OS 안에서 텍스트·코드·계산 결과를 복사하면 자동으로 이곳에 최대 50개까지 기록됩니다.'
                : '검색 조건에 맞는 클립보드 항목이 없습니다.'}
            </div>
          ) : (
            filtered.map((item, idx) => {
              const isSel = idx === safeIdx;
              const isMono = item.kind === 'code' || item.kind === 'math';
              return (
                <div
                  key={item.id}
                  onMouseEnter={() => setSelectedIdx(idx)}
                  onClick={() => void copyEntry(item)}
                  style={{
                    padding: '9px 11px',
                    borderRadius: 10,
                    background: isSel ? 'var(--accent-soft)' : 'var(--surface-panel)',
                    border: isSel
                      ? '1px solid var(--accent)'
                      : '1px solid var(--border-subtle)',
                    cursor: 'pointer',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: 6,
                    transition: 'background 120ms ease, border-color 120ms ease',
                  }}
                >
                  <div
                    style={{
                      display: 'flex',
                      alignItems: 'center',
                      justifyContent: 'space-between',
                      gap: 8,
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', gap: 6, fontSize: 11, color: 'var(--text-secondary)' }}>
                      <KindIcon kind={item.kind} />
                      <span>{item.source || 'AetherOS'}</span>
                      <span>·</span>
                      <span>{formatRelativeTime(item.copiedAt)}</span>
                      <span>·</span>
                      <span>{item.text.length.toLocaleString()}자</span>
                      {item.pinned && (
                        <span
                          style={{
                            padding: '0 6px',
                            borderRadius: 999,
                            background: 'rgba(255, 159, 10, 0.2)',
                            color: '#ff9f0a',
                            fontWeight: 700,
                            fontSize: 10,
                          }}
                        >
                          고정
                        </span>
                      )}
                    </div>

                    <div
                      style={{ display: 'flex', alignItems: 'center', gap: 4 }}
                      onClick={(e) => e.stopPropagation()}
                    >
                      <button
                        type="button"
                        className="win-tool-btn"
                        title={item.pinned ? '고정 해제' : '상단 고정'}
                        onClick={() => togglePinClipboard(item.id)}
                      >
                        {item.pinned ? <PinOff size={12.5} color="#ff9f0a" /> : <Pin size={12.5} />}
                      </button>
                      <button
                        type="button"
                        className="win-tool-btn"
                        title="클립보드에 다시 복사"
                        onClick={() => void copyEntry(item)}
                      >
                        {copiedId === item.id ? (
                          <Check size={12.5} color="#30d158" />
                        ) : (
                          <Copy size={12.5} />
                        )}
                      </button>
                      <button
                        type="button"
                        className="win-tool-btn"
                        title="삭제"
                        onClick={() => deleteClipboardEntry(item.id)}
                      >
                        <Trash2 size={12.5} />
                      </button>
                    </div>
                  </div>

                  <pre
                    style={{
                      margin: 0,
                      fontFamily: isMono ? 'var(--font-mono)' : 'var(--font-sans)',
                      fontSize: isMono ? 11.8 : 12.5,
                      lineHeight: 1.48,
                      color: 'var(--text-primary)',
                      whiteSpace: 'pre-wrap',
                      wordBreak: 'break-word',
                      maxHeight: 84,
                      overflow: 'hidden',
                    }}
                  >
                    {item.text.slice(0, 320)}
                    {item.text.length > 320 ? '…' : ''}
                  </pre>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          style={{
            padding: '7px 14px',
            borderTop: '1px solid var(--border-subtle)',
            background: 'var(--surface-panel)',
            fontSize: 11,
            color: 'var(--text-muted)',
            display: 'flex',
            justifyContent: 'space-between',
          }}
        >
          <span>단축키: Ctrl / ⌘ + Shift + V</span>
          <span>↑/↓ 이동 · Enter 재복사 · Pin 항목은 비우기 시 유지</span>
        </div>
      </div>
    </div>
  );
}
