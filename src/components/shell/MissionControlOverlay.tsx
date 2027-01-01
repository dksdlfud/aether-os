import {
  BookmarkPlus,
  Check,
  Columns2,
  Layers,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { APP_DEFINITIONS } from '../../os/registry/apps';
import { useSystemStore } from '../../os/store/useSystemStore';
import { MAX_SPACES, useWindowStore } from '../../os/store/useWindowStore';
import { AppSquircleIcon } from '../ui/OsIcons';

export function MissionControlOverlay() {
  const missionControlOpen = useWindowStore((s) => s.missionControlOpen);
  const setMissionControlOpen = useWindowStore((s) => s.setMissionControlOpen);
  const spaces = useWindowStore((s) => s.spaces);
  const activeSpaceId = useWindowStore((s) => s.activeSpaceId);
  const windows = useWindowStore((s) => s.windows);
  const activeWindowId = useWindowStore((s) => s.activeWindowId);
  const stageManagerEnabled = useWindowStore((s) => s.stageManagerEnabled);
  const toggleStageManager = useWindowStore((s) => s.toggleStageManager);
  const layoutPresets = useWindowStore((s) => s.layoutPresets);

  const switchSpace = useWindowStore((s) => s.switchSpace);
  const switchSpaceByDelta = useWindowStore((s) => s.switchSpaceByDelta);
  const addSpace = useWindowStore((s) => s.addSpace);
  const renameSpace = useWindowStore((s) => s.renameSpace);
  const removeSpace = useWindowStore((s) => s.removeSpace);
  const moveWindowToSpace = useWindowStore((s) => s.moveWindowToSpace);
  const focusWindow = useWindowStore((s) => s.focusWindow);
  const closeWindow = useWindowStore((s) => s.closeWindow);
  const saveCurrentLayoutPreset = useWindowStore((s) => s.saveCurrentLayoutPreset);
  const applyLayoutPreset = useWindowStore((s) => s.applyLayoutPreset);
  const deleteLayoutPreset = useWindowStore((s) => s.deleteLayoutPreset);

  const wallpaper = useSystemStore((s) => s.wallpaper);

  const [renamingSpaceId, setRenamingSpaceId] = useState<string | null>(null);
  const [spaceNameDraft, setSpaceNameDraft] = useState('');
  const [savingPreset, setSavingPreset] = useState(false);
  const [presetNameDraft, setPresetNameDraft] = useState('');

  useEffect(() => {
    if (!missionControlOpen) return;
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const inInput = target && ['INPUT', 'TEXTAREA'].includes(target.tagName);
      if (e.key === 'Escape' || e.key === 'F3') {
        e.preventDefault();
        setMissionControlOpen(false);
      } else if (!inInput && e.key === 'ArrowLeft') {
        e.preventDefault();
        switchSpaceByDelta(-1);
      } else if (!inInput && e.key === 'ArrowRight') {
        e.preventDefault();
        switchSpaceByDelta(1);
      }
    };
    window.addEventListener('keydown', onKey, true);
    return () => window.removeEventListener('keydown', onKey, true);
  }, [missionControlOpen, setMissionControlOpen, switchSpaceByDelta]);

  if (!missionControlOpen) return null;

  const fallbackSpaceId = spaces[0]?.id ?? 'space-1';
  const activeSpace = spaces.find((sp) => sp.id === activeSpaceId) ?? spaces[0];
  const spaceWindows = windows
    .filter((w) => (w.spaceId || fallbackSpaceId) === activeSpaceId)
    .sort((a, b) => b.zIndex - a.zIndex);

  const vw = typeof window !== 'undefined' ? window.innerWidth : 1366;
  const vh = typeof window !== 'undefined' ? window.innerHeight : 820;

  const commitSpaceRename = () => {
    if (renamingSpaceId && spaceNameDraft.trim()) {
      renameSpace(renamingSpaceId, spaceNameDraft.trim());
    }
    setRenamingSpaceId(null);
  };

  const handleSavePreset = () => {
    if (!presetNameDraft.trim()) return;
    const saved = saveCurrentLayoutPreset(presetNameDraft.trim());
    if (saved) {
      setPresetNameDraft('');
      setSavingPreset(false);
    }
  };

  return (
    <div
      id="mission-control-overlay"
      role="dialog"
      aria-label="Mission Control"
      className="mc-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setMissionControlOpen(false);
      }}
    >
      {/* Top Spaces Strip */}
      <div className="mc-spaces-bar" onMouseDown={(e) => e.stopPropagation()}>
        <div className="mc-spaces-list">
          {spaces.map((sp, idx) => {
            const isCurrent = sp.id === activeSpaceId;
            const winsInSpace = windows.filter(
              (w) => (w.spaceId || fallbackSpaceId) === sp.id && !w.isMinimized
            );
            const totalInSpace = windows.filter(
              (w) => (w.spaceId || fallbackSpaceId) === sp.id
            ).length;

            return (
              <div
                key={sp.id}
                className={`mc-space-card ${isCurrent ? 'is-active' : ''}`}
                onClick={() => switchSpace(sp.id)}
              >
                <div
                  className="mc-space-thumb"
                  style={{ backgroundImage: `url(${wallpaper})` }}
                >
                  {/* Proportional miniature silhouettes of open windows in this Space */}
                  {winsInSpace.slice(0, 6).map((w) => (
                    <div
                      key={w.id}
                      className="mc-space-mini-win"
                      style={{
                        left: `${Math.max(2, Math.min(82, (w.x / vw) * 100))}%`,
                        top: `${Math.max(6, Math.min(76, (w.y / vh) * 100))}%`,
                        width: `${Math.max(14, Math.min(92, (w.width / vw) * 100))}%`,
                        height: `${Math.max(14, Math.min(84, (w.height / vh) * 100))}%`,
                      }}
                    />
                  ))}
                  <span className="mc-space-badge">{idx + 1}</span>
                  {totalInSpace > 0 && (
                    <span className="mc-space-count">{totalInSpace}창</span>
                  )}
                  {spaces.length > 1 && (
                    <button
                      type="button"
                      className="mc-space-del-btn"
                      title="데스크톱 삭제 (창은 이전 데스크톱으로 이동)"
                      onClick={(e) => {
                        e.stopPropagation();
                        removeSpace(sp.id);
                      }}
                    >
                      <X size={10} />
                    </button>
                  )}
                </div>

                <div className="mc-space-label-row" onClick={(e) => e.stopPropagation()}>
                  {renamingSpaceId === sp.id ? (
                    <input
                      autoFocus
                      className="mc-space-rename-input"
                      value={spaceNameDraft}
                      onChange={(e) => setSpaceNameDraft(e.target.value)}
                      onBlur={commitSpaceRename}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') commitSpaceRename();
                        if (e.key === 'Escape') setRenamingSpaceId(null);
                      }}
                    />
                  ) : (
                    <>
                      <button
                        type="button"
                        className="mc-space-name-btn"
                        onClick={() => switchSpace(sp.id)}
                        onDoubleClick={() => {
                          setRenamingSpaceId(sp.id);
                          setSpaceNameDraft(sp.name);
                        }}
                      >
                        {sp.name}
                      </button>
                      <button
                        type="button"
                        className="mc-space-edit-btn"
                        title="Space 이름 변경"
                        onClick={() => {
                          setRenamingSpaceId(sp.id);
                          setSpaceNameDraft(sp.name);
                        }}
                      >
                        <Pencil size={10} />
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}

          {spaces.length < MAX_SPACES && (
            <button
              type="button"
              id="btn-mc-add-space"
              className="mc-add-space-btn"
              onClick={() => {
                const newId = addSpace();
                if (newId) switchSpace(newId);
              }}
              title="새 가상 데스크톱 추가 (최대 4개)"
            >
              <Plus size={18} />
              <span>새 데스크톱</span>
            </button>
          )}
        </div>

        {/* Right Controls: Stage Manager + Close */}
        <div className="mc-top-actions">
          <button
            type="button"
            id="btn-mc-stage-toggle"
            className={`mc-pill-btn ${stageManagerEnabled ? 'is-on' : ''}`}
            onClick={toggleStageManager}
          >
            <Columns2 size={13} />
            <span>Stage Manager: {stageManagerEnabled ? '켬' : '끔'}</span>
          </button>
          <button
            type="button"
            className="mc-pill-btn"
            onClick={() => setMissionControlOpen(false)}
          >
            <X size={13} />
            <span>닫기 (F3 / Esc)</span>
          </button>
        </div>
      </div>

      {/* Layout Presets Bar */}
      <div className="mc-presets-bar" onMouseDown={(e) => e.stopPropagation()}>
        <div className="mc-presets-title">
          <Layers size={13} />
          <span>레이아웃 프리셋</span>
        </div>
        <div className="mc-presets-list">
          {layoutPresets.map((preset) => (
            <div key={preset.id} className="mc-preset-chip">
              <button
                type="button"
                className="mc-preset-apply"
                title={preset.description}
                onClick={() => applyLayoutPreset(preset.id)}
              >
                <span className="mc-preset-name">{preset.name}</span>
                <span className="mc-preset-desc">{preset.windows.length}창</span>
              </button>
              {!preset.builtIn && (
                <button
                  type="button"
                  className="mc-preset-del"
                  title="프리셋 삭제"
                  onClick={() => deleteLayoutPreset(preset.id)}
                >
                  <Trash2 size={11} />
                </button>
              )}
            </div>
          ))}

          {savingPreset ? (
            <div className="mc-preset-save-form">
              <input
                autoFocus
                className="mc-preset-input"
                placeholder="프리셋 이름 (예: 디자인 작업)"
                value={presetNameDraft}
                onChange={(e) => setPresetNameDraft(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') handleSavePreset();
                  if (e.key === 'Escape') setSavingPreset(false);
                }}
              />
              <button type="button" className="mc-pill-btn is-on" onClick={handleSavePreset}>
                <Check size={12} />
                <span>저장</span>
              </button>
              <button
                type="button"
                className="mc-pill-btn"
                onClick={() => setSavingPreset(false)}
              >
                <X size={12} />
              </button>
            </div>
          ) : (
            <button
              type="button"
              id="btn-mc-save-preset"
              className="mc-pill-btn"
              onClick={() => setSavingPreset(true)}
            >
              <BookmarkPlus size={13} />
              <span>현재 배치 저장</span>
            </button>
          )}
        </div>
      </div>

      {/* Center Exposé Window Grid */}
      <div className="mc-stage" onMouseDown={(e) => {
        if (e.target === e.currentTarget) setMissionControlOpen(false);
      }}>
        <div className="mc-stage-header">
          <span>
            <strong>{activeSpace?.name}</strong> · 열린 창 {spaceWindows.length}개
          </span>
          <span className="mc-stage-hint">
            클릭하여 창 전환 · ← / → Space 이동 · Ctrl + ← / → 평상시 Space 전환
          </span>
        </div>

        {spaceWindows.length === 0 ? (
          <div className="mc-empty-stage">
            <div style={{ fontSize: 15, fontWeight: 700, marginBottom: 6 }}>
              이 데스크톱({activeSpace?.name})에 열려 있는 창이 없습니다
            </div>
            <div style={{ fontSize: 12.5, opacity: 0.78 }}>
              상단의 <strong>레이아웃 프리셋</strong>을 클릭해 작업 환경을 즉시 열거나, 다른 Space를 선택해 보세요.
            </div>
          </div>
        ) : (
          <div className="mc-expose-grid">
            {spaceWindows.map((win) => {
              const def = APP_DEFINITIONS[win.appId];
              const isFocused = activeWindowId === win.id && !win.isMinimized;
              const otherSpaces = spaces.filter((sp) => sp.id !== activeSpaceId);

              return (
                <div
                  key={win.id}
                  className={`mc-window-card ${isFocused ? 'is-focused' : ''} ${
                    win.isMinimized ? 'is-minimized' : ''
                  }`}
                  onClick={() => focusWindow(win.id)}
                >
                  {/* Miniature Titlebar */}
                  <div className="mc-win-head">
                    <div className="mc-win-dots">
                      <span style={{ background: '#ff5f57' }} />
                      <span style={{ background: '#febc2e' }} />
                      <span style={{ background: '#28c840' }} />
                    </div>
                    <span className="mc-win-title">{win.title}</span>
                    <button
                      type="button"
                      className="mc-win-close"
                      title="창 닫기"
                      onClick={(e) => {
                        e.stopPropagation();
                        closeWindow(win.id);
                      }}
                    >
                      <X size={12} />
                    </button>
                  </div>

                  {/* Preview Body */}
                  <div className="mc-win-body">
                    <AppSquircleIcon appId={win.appId} size={52} />
                    <div className="mc-win-appname">{def?.name ?? win.appId}</div>
                    <div className="mc-win-meta">
                      {win.isMinimized
                        ? '최소화됨 (클릭해 복원)'
                        : `${Math.round(win.width)} × ${Math.round(win.height)}`}
                    </div>
                  </div>

                  {/* Quick Move to Another Space */}
                  {otherSpaces.length > 0 && (
                    <div className="mc-win-move-bar" onClick={(e) => e.stopPropagation()}>
                      <span className="mc-win-move-label">이동:</span>
                      {otherSpaces.map((sp) => (
                        <button
                          key={sp.id}
                          type="button"
                          className="mc-win-move-pill"
                          onClick={() => moveWindowToSpace(win.id, sp.id)}
                        >
                          {sp.name}
                        </button>
                      ))}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
