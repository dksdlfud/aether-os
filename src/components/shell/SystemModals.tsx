import {
  AlertTriangle,
  CloudDownload,
  CloudUpload,
  Download,
  Keyboard,
  Lock,
  LockOpen,
  Layers,
  X,
} from 'lucide-react';
import React, { useEffect, useState } from 'react';
import { APP_DEFINITIONS } from '../../os/registry/apps';
import { useDriveSyncStore } from '../../os/store/useDriveSyncStore';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import { getBaseName } from '../../os/vfs/pathUtils';
import { AppSquircleIcon } from '../ui/OsIcons';

export function SystemModals() {
  const windowSwitcherOpen = useSystemStore((s) => s.windowSwitcherOpen);
  const setWindowSwitcherOpen = useSystemStore((s) => s.setWindowSwitcherOpen);
  const cheatSheetOpen = useSystemStore((s) => s.cheatSheetOpen);
  const setCheatSheetOpen = useSystemStore((s) => s.setCheatSheetOpen);
  const cryptoPrompt = useSystemStore((s) => s.cryptoPrompt);
  const closeCryptoPrompt = useSystemStore((s) => s.closeCryptoPrompt);

  const windows = useWindowStore((s) => s.windows);
  const activeWindowId = useWindowStore((s) => s.activeWindowId);
  const focusWindow = useWindowStore((s) => s.focusWindow);
  const closeActiveWindow = useWindowStore((s) => s.closeActiveWindow);
  const minimizeWindow = useWindowStore((s) => s.minimizeWindow);

  const encryptNodeWithPassword = useVfsStore((s) => s.encryptNodeWithPassword);
  const decryptNodeWithPassword = useVfsStore((s) => s.decryptNodeWithPassword);

  const conflict = useDriveSyncStore((s) => s.conflict);
  const lastSyncedAt = useDriveSyncStore((s) => s.lastSyncedAt);
  const resolveConflictUseRemote = useDriveSyncStore((s) => s.resolveConflictUseRemote);
  const resolveConflictUseLocal = useDriveSyncStore((s) => s.resolveConflictUseLocal);
  const resolveConflictBackupThenRemote = useDriveSyncStore(
    (s) => s.resolveConflictBackupThenRemote
  );
  const resolveConflictSmartMerge = useDriveSyncStore((s) => s.resolveConflictSmartMerge);

  const [switcherIdx, setSwitcherIdx] = useState(0);

  // Crypto modal local state
  const [pass1, setPass1] = useState('');
  const [pass2, setPass2] = useState('');
  const [cryptoErr, setCryptoErr] = useState<string | null>(null);
  const [cryptoBusy, setCryptoBusy] = useState(false);

  useEffect(() => {
    setPass1('');
    setPass2('');
    setCryptoErr(null);
    setCryptoBusy(false);
  }, [cryptoPrompt]);

  const orderedWindows = [...windows].sort((a, b) => b.zIndex - a.zIndex);

  // Global OS Keyboard Shortcuts
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditingText =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.isContentEditable ||
          Boolean(target.closest('.cm-editor')));

      // F3 or Ctrl + ArrowUp -> Mission Control
      if (e.key === 'F3' || (e.ctrlKey && !e.metaKey && !e.altKey && e.key === 'ArrowUp' && !isEditingText)) {
        e.preventDefault();
        useWindowStore.getState().toggleMissionControl();
        return;
      }

      // Ctrl + ArrowLeft / ArrowRight -> Switch Spaces (Virtual Desktops)
      if (
        e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        !isEditingText &&
        (e.key === 'ArrowLeft' || e.key === 'ArrowRight')
      ) {
        e.preventDefault();
        useWindowStore.getState().switchSpaceByDelta(e.key === 'ArrowLeft' ? -1 : 1);
        return;
      }

      // Ctrl + 1..4 -> Jump directly to Space 1..4
      if (
        e.ctrlKey &&
        !e.metaKey &&
        !e.altKey &&
        !e.shiftKey &&
        !isEditingText &&
        ['1', '2', '3', '4'].includes(e.key)
      ) {
        const spaces = useWindowStore.getState().spaces;
        const target = spaces[Number(e.key) - 1];
        if (target) {
          e.preventDefault();
          useWindowStore.getState().switchSpace(target.id);
          return;
        }
      }

      // Ctrl/Cmd + Shift + V -> Clipboard History Manager
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey && e.key.toLowerCase() === 'v') {
        e.preventDefault();
        useSystemStore
          .getState()
          .setClipboardOpen(!useSystemStore.getState().clipboardOpen);
        return;
      }

      // Ctrl/Cmd + Shift + 4 -> Screen Capture & Annotation Studio
      if (
        (e.ctrlKey || e.metaKey) &&
        e.shiftKey &&
        !e.altKey &&
        (e.key === '4' || e.code === 'Digit4')
      ) {
        e.preventDefault();
        useSystemStore.getState().setScreenCaptureOpen(true);
        return;
      }

      // F1 or Ctrl+/ -> Shortcut Cheat Sheet
      if (e.key === 'F1' || ((e.ctrlKey || e.metaKey) && e.key === '/' && !isEditingText)) {
        e.preventDefault();
        setCheatSheetOpen(!useSystemStore.getState().cheatSheetOpen);
        return;
      }

      // Alt + ` (Backquote) or Ctrl + ` or Alt + Tab -> Window Switcher
      if (
        ((e.altKey || e.ctrlKey) && e.code === 'Backquote') ||
        (e.altKey && e.key === 'Tab')
      ) {
        e.preventDefault();
        const wins = [...useWindowStore.getState().windows].sort(
          (a, b) => b.zIndex - a.zIndex
        );
        if (wins.length === 0) return;

        if (!useSystemStore.getState().windowSwitcherOpen) {
          setWindowSwitcherOpen(true);
          setSwitcherIdx(wins.length > 1 ? 1 : 0);
        } else {
          setSwitcherIdx((i) => (i + 1) % wins.length);
        }
        return;
      }

      if (useSystemStore.getState().windowSwitcherOpen) {
        if (e.key === 'Enter') {
          e.preventDefault();
          const wins = [...useWindowStore.getState().windows].sort(
            (a, b) => b.zIndex - a.zIndex
          );
          const chosen = wins[switcherIdx] ?? wins[0];
          if (chosen) focusWindow(chosen.id);
          setWindowSwitcherOpen(false);
          return;
        }
        if (e.key === 'Escape') {
          setWindowSwitcherOpen(false);
          return;
        }
      }

      // Alt + W -> Close active window
      if (e.altKey && e.key.toLowerCase() === 'w') {
        e.preventDefault();
        closeActiveWindow();
        return;
      }

      // Alt + M -> Minimize active window
      if (e.altKey && e.key.toLowerCase() === 'm') {
        e.preventDefault();
        const act = useWindowStore.getState().activeWindowId;
        if (act) minimizeWindow(act);
        return;
      }

      if (e.key === 'Escape') {
        if (useSystemStore.getState().cheatSheetOpen) {
          setCheatSheetOpen(false);
        } else if (useSystemStore.getState().cryptoPrompt) {
          closeCryptoPrompt();
        }
      }
    };

    const onKeyUp = (e: KeyboardEvent) => {
      if (
        useSystemStore.getState().windowSwitcherOpen &&
        (e.key === 'Alt' || e.key === 'Control')
      ) {
        const wins = [...useWindowStore.getState().windows].sort(
          (a, b) => b.zIndex - a.zIndex
        );
        const chosen = wins[switcherIdx] ?? wins[0];
        if (chosen) focusWindow(chosen.id);
        setWindowSwitcherOpen(false);
      }
    };

    window.addEventListener('keydown', onKeyDown);
    window.addEventListener('keyup', onKeyUp);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      window.removeEventListener('keyup', onKeyUp);
    };
  }, [
    closeActiveWindow,
    closeCryptoPrompt,
    focusWindow,
    minimizeWindow,
    setCheatSheetOpen,
    setWindowSwitcherOpen,
    switcherIdx,
  ]);

  const handleCryptoSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cryptoPrompt) return;
    setCryptoErr(null);

    if (cryptoPrompt.mode === 'encrypt' && pass1 !== pass2) {
      setCryptoErr('비밀번호 확인이 일치하지 않습니다.');
      return;
    }

    setCryptoBusy(true);
    try {
      if (cryptoPrompt.mode === 'encrypt') {
        await encryptNodeWithPassword(cryptoPrompt.targetPath, pass1);
      } else {
        await decryptNodeWithPassword(cryptoPrompt.targetPath, pass1);
      }
      closeCryptoPrompt();
    } catch (err) {
      setCryptoErr(err instanceof Error ? err.message : '암호화 작업에 실패했습니다.');
    } finally {
      setCryptoBusy(false);
    }
  };

  return (
    <>
      {/* 1. Window Switcher Overlay (Alt + ` / Alt + Tab) */}
      {windowSwitcherOpen && orderedWindows.length > 0 && (
        <div
          className="spotlight-backdrop"
          style={{ alignItems: 'center', paddingTop: 0 }}
          onMouseDown={() => setWindowSwitcherOpen(false)}
        >
          <div
            className="os-popover"
            onMouseDown={(e) => e.stopPropagation()}
            style={{
              padding: '18px 22px',
              maxWidth: '90vw',
              display: 'flex',
              flexDirection: 'column',
              gap: 12,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                fontSize: 12,
                color: 'var(--text-secondary)',
                fontWeight: 600,
              }}
            >
              <span style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                <Layers size={14} color="var(--accent)" />
                빠른 창 전환기 (Alt + `)
              </span>
              <span>키를 놓거나 클릭하여 전환</span>
            </div>

            <div style={{ display: 'flex', gap: 10, overflowX: 'auto', paddingBottom: 4 }}>
              {orderedWindows.map((w, idx) => {
                const isSel = idx === switcherIdx % orderedWindows.length;
                return (
                  <button
                    key={w.id}
                    type="button"
                    onClick={() => {
                      focusWindow(w.id);
                      setWindowSwitcherOpen(false);
                    }}
                    style={{
                      width: 124,
                      padding: '14px 10px',
                      borderRadius: 14,
                      border: isSel
                        ? '2px solid var(--accent)'
                        : '1px solid var(--border-subtle)',
                      background: isSel ? 'var(--accent-soft)' : 'var(--surface-panel)',
                      color: 'var(--text-primary)',
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: 'center',
                      gap: 8,
                      cursor: 'pointer',
                    }}
                  >
                    <AppSquircleIcon appId={w.appId} size={44} />
                    <span
                      style={{
                        fontSize: 12,
                        fontWeight: 600,
                        maxWidth: '100%',
                        overflow: 'hidden',
                        textOverflow: 'ellipsis',
                        whiteSpace: 'nowrap',
                      }}
                    >
                      {w.title}
                    </span>
                    <span style={{ fontSize: 10.5, color: 'var(--text-muted)' }}>
                      {w.isMinimized
                        ? '최소화됨'
                        : w.id === activeWindowId
                          ? '현재 활성'
                          : APP_DEFINITIONS[w.appId].name}
                    </span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* 2. Keyboard Shortcut & Terminal Cheat Sheet Modal (F1) */}
      {cheatSheetOpen && (
        <div
          className="spotlight-backdrop"
          style={{ alignItems: 'center', paddingTop: 0 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) setCheatSheetOpen(false);
          }}
        >
          <div
            className="os-popover"
            style={{
              width: 'min(680px, calc(100vw - 28px))',
              maxHeight: '84vh',
              overflowY: 'auto',
              padding: 22,
            }}
          >
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                marginBottom: 16,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                <Keyboard size={19} color="var(--accent)" />
                <span style={{ fontSize: 16, fontWeight: 700 }}>
                  AetherOS 단축키 & 명령어 가이드
                </span>
              </div>
              <button
                type="button"
                className="win-tool-btn"
                onClick={() => setCheatSheetOpen(false)}
              >
                <X size={15} />
              </button>
            </div>

            <div
              style={{
                display: 'grid',
                gridTemplateColumns: 'repeat(auto-fit, minmax(270px, 1fr))',
                gap: 14,
              }}
            >
              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--surface-panel)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>
                  전역 OS & 창 제어
                </div>
                {[
                  ['F3 또는 Ctrl + ↑', 'Mission Control 전체 창 보기 & 레이아웃 프리셋'],
                  ['Ctrl + ← / →', '가상 데스크톱 (Spaces) 좌우 전환'],
                  ['Ctrl + 1 ~ 4', '특정 데스크톱 Space로 바로 이동'],
                  ['Ctrl / ⌘ + K', 'Spotlight 앱·파일·수식·단위 변환 검색'],
                  ['Ctrl / ⌘ + Shift + V', '클립보드 히스토리 매니저 (검색·고정·재복사)'],
                  ['Ctrl / ⌘ + Shift + 4', '화면 캡처 & 어노테이션 스튜디오'],
                  ['Alt + ` (백틱)', '열린 창 빠른 전환기 (Window Switcher)'],
                  ['Alt + W / Alt + M', '현재 활성 창 닫기 / 최소화'],
                  ['F1 또는 Ctrl + /', '단축키 가이드 열기 / 닫기'],
                  ['창 화면 끝 드래그', '7구역 Aero Snap 화면 자동 분할'],
                ].map(([k, desc]) => (
                  <div
                    key={k}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 12,
                      padding: '5px 0',
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <kbd
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 600,
                        color: 'var(--accent)',
                      }}
                    >
                      {k}
                    </kbd>
                    <span style={{ color: 'var(--text-secondary)' }}>{desc}</span>
                  </div>
                ))}
              </div>

              <div
                style={{
                  padding: 14,
                  borderRadius: 12,
                  background: 'var(--surface-panel)',
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <div style={{ fontWeight: 700, fontSize: 13, marginBottom: 10 }}>
                  바탕화면 · 탐색기 · 보안
                </div>
                {[
                  ['Space', '선택한 파일 즉시 훑어보기 (Quick Look)'],
                  ['Ctrl / ⌘ + C, X, V', '파일/폴더 복사, 잘라내기, 붙여넣기'],
                  ['Ctrl / ⌘ + A', '현재 위치 모든 파일 선택'],
                  ['F2 / Delete', '이름 바꾸기 / 휴지통으로 이동'],
                  ['아이콘 드래그', '바탕화면 원하는 위치에 자유 고정'],
                  ['우클릭 → AES 암호화', '비밀번호 기반 .enc 종단간 암호화'],
                  ['CodePad ⌘ + S', '파일 저장 및 버전 히스토리 자동 스냅샷'],
                  ['터미널 neofetch / help', '가상 셸 시스템 상태 및 명령어 목록'],
                ].map(([k, desc]) => (
                  <div
                    key={k}
                    style={{
                      display: 'flex',
                      justifyContent: 'space-between',
                      fontSize: 12,
                      padding: '5px 0',
                      borderBottom: '1px solid var(--border-subtle)',
                    }}
                  >
                    <kbd
                      style={{
                        fontFamily: 'var(--font-mono)',
                        fontWeight: 600,
                        color: 'var(--accent)',
                      }}
                    >
                      {k}
                    </kbd>
                    <span style={{ color: 'var(--text-secondary)' }}>{desc}</span>
                  </div>
                ))}
              </div>
            </div>
          </div>
        </div>
      )}

      {/* 3. AES-256-GCM File Encryption / Decryption Modal */}
      {cryptoPrompt && (
        <div
          className="spotlight-backdrop"
          style={{ alignItems: 'center', paddingTop: 0 }}
          onMouseDown={(e) => {
            if (e.target === e.currentTarget) closeCryptoPrompt();
          }}
        >
          <form
            onSubmit={(e) => void handleCryptoSubmit(e)}
            className="os-popover"
            style={{
              width: 'min(420px, calc(100vw - 28px))',
              padding: 22,
              display: 'flex',
              flexDirection: 'column',
              gap: 14,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: 9 }}>
                {cryptoPrompt.mode === 'encrypt' ? (
                  <Lock size={18} color="#fbbf24" />
                ) : (
                  <LockOpen size={18} color="#34d399" />
                )}
                <span style={{ fontSize: 15.5, fontWeight: 700 }}>
                  {cryptoPrompt.mode === 'encrypt'
                    ? 'AES-256 파일 암호화 잠금'
                    : '암호화 파일 잠금 해제'}
                </span>
              </div>
              <button
                type="button"
                className="win-tool-btn"
                onClick={closeCryptoPrompt}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.55 }}>
              대상 파일: <strong style={{ color: 'var(--text-primary)' }}>{getBaseName(cryptoPrompt.targetPath)}</strong>
              <br />
              {cryptoPrompt.mode === 'encrypt'
                ? '브라우저 내장 PBKDF2 + AES-256-GCM으로 암호화합니다. Google Drive 동기화 시에도 암호화된 상태로 안전하게 보관됩니다. (비밀번호 분실 시 복구 불가)'
                : '이 파일을 암호화할 때 설정한 비밀번호를 입력하면 원본 파일로 즉시 복원됩니다.'}
            </div>

            <input
              autoFocus
              type="password"
              className="os-input"
              style={{ height: 36 }}
              placeholder="비밀번호 입력"
              value={pass1}
              onChange={(e) => setPass1(e.target.value)}
              required
            />

            {cryptoPrompt.mode === 'encrypt' && (
              <input
                type="password"
                className="os-input"
                style={{ height: 36 }}
                placeholder="비밀번호 한 번 더 확인"
                value={pass2}
                onChange={(e) => setPass2(e.target.value)}
                required
              />
            )}

            {cryptoErr && (
              <div style={{ fontSize: 12, color: '#fb7185' }}>{cryptoErr}</div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 8, marginTop: 4 }}>
              <button
                type="button"
                className="os-btn"
                onClick={closeCryptoPrompt}
                disabled={cryptoBusy}
              >
                취소
              </button>
              <button
                type="submit"
                className="os-btn os-btn-primary"
                disabled={cryptoBusy || !pass1}
              >
                {cryptoBusy
                  ? '처리 중...'
                  : cryptoPrompt.mode === 'encrypt'
                    ? '암호화 잠금 (.enc)'
                    : '잠금 해제'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 4. Google Drive Sync Conflict Resolution Modal */}
      {conflict && (() => {
        const localNodes = useVfsStore.getState().nodes;
        const localFiles = Object.values(localNodes).filter((n) => n.type === 'file');
        const localBytes = localFiles.reduce((acc, n) => acc + (n.size || 0), 0);
        const remoteSizeNum = conflict.remoteSize ? Number(conflict.remoteSize) : 0;

        return (
          <div
            className="spotlight-backdrop"
            style={{ alignItems: 'center', paddingTop: 0 }}
          >
            <div
              className="os-popover"
              style={{
                width: 'min(520px, calc(100vw - 28px))',
                padding: 22,
                display: 'flex',
                flexDirection: 'column',
                gap: 14,
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                <AlertTriangle size={20} color="#fbbf24" />
                <span style={{ fontSize: 16, fontWeight: 700 }}>
                  Google Drive 동기화 충돌 감지
                </span>
              </div>

              <p style={{ margin: 0, fontSize: 12.5, color: 'var(--text-secondary)', lineHeight: 1.6 }}>
                현재 기기의 미저장 변경사항과 다른 기기의 클라우드 업데이트가 동시에 감지되어 자동
                덮어쓰기를 멈췄습니다. 덮어쓰기 전 로컬 복구 스냅샷이 IndexedDB에 자동 보관됩니다.
              </p>

              {/* Local vs Remote Comparison Grid */}
              <div
                style={{
                  display: 'grid',
                  gridTemplateColumns: '1fr 1fr',
                  gap: 10,
                }}
              >
                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--surface-panel)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 11.5,
                    lineHeight: 1.55,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 4 }}>
                    현재 기기 (로컬)
                  </div>
                  <div>파일 {localFiles.length}개 · {(localBytes / 1024).toFixed(1)} KB</div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    마지막 동기화: {lastSyncedAt ? new Date(lastSyncedAt).toLocaleString('ko-KR') : '없음'}
                  </div>
                </div>

                <div
                  style={{
                    padding: '10px 12px',
                    borderRadius: 10,
                    background: 'var(--surface-panel)',
                    border: '1px solid var(--border-subtle)',
                    fontSize: 11.5,
                    lineHeight: 1.55,
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: 12, marginBottom: 4 }}>
                    Google Drive (클라우드)
                  </div>
                  <div>
                    스냅샷 {remoteSizeNum > 0 ? `${(remoteSizeNum / 1024).toFixed(1)} KB` : '크기 확인됨'}
                  </div>
                  <div style={{ color: 'var(--text-muted)' }}>
                    수정됨: {new Date(conflict.remoteModifiedTime).toLocaleString('ko-KR')}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                <button
                  type="button"
                  className="os-btn os-btn-primary"
                  style={{ height: 38, justifyContent: 'flex-start', padding: '0 14px' }}
                  onClick={() => void resolveConflictSmartMerge()}
                >
                  <Layers size={14} />
                  <span>양쪽 병합 — 파일별 최신 수정본 유지 후 동기화 (권장)</span>
                </button>

                <button
                  type="button"
                  className="os-btn"
                  style={{ height: 36, justifyContent: 'flex-start', padding: '0 14px' }}
                  onClick={() => void resolveConflictBackupThenRemote()}
                >
                  <Download size={14} />
                  <span>로컬 .ZIP 백업 다운로드 후 클라우드 불러오기</span>
                </button>

                <button
                  type="button"
                  className="os-btn"
                  style={{ height: 36, justifyContent: 'flex-start', padding: '0 14px' }}
                  onClick={() => void resolveConflictUseRemote()}
                >
                  <CloudDownload size={14} />
                  <span>클라우드 버전 사용 (로컬 자동 스냅샷 저장 후 덮어쓰기)</span>
                </button>

                <button
                  type="button"
                  className="os-btn"
                  style={{ height: 36, justifyContent: 'flex-start', padding: '0 14px' }}
                  onClick={() => void resolveConflictUseLocal()}
                >
                  <CloudUpload size={14} />
                  <span>현재 기기 버전으로 클라우드 덮어쓰기 (Push)</span>
                </button>
              </div>
            </div>
          </div>
        );
      })()}
    </>
  );
}
