import { X } from 'lucide-react';
import { useEffect } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';

export function ContextMenuOverlay() {
  const contextMenu = useSystemStore((s) => s.contextMenu);
  const closeContextMenu = useSystemStore((s) => s.closeContextMenu);

  useEffect(() => {
    if (!contextMenu) return;
    const onGlobalClick = () => closeContextMenu();
    const onEsc = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeContextMenu();
    };
    window.addEventListener('click', onGlobalClick);
    window.addEventListener('keydown', onEsc);
    return () => {
      window.removeEventListener('click', onGlobalClick);
      window.removeEventListener('keydown', onEsc);
    };
  }, [contextMenu, closeContextMenu]);

  if (!contextMenu) return null;

  return (
    <div
      className="os-popover os-context-menu lg-reactive"
      style={{ left: contextMenu.x, top: contextMenu.y }}
      onClick={(e) => e.stopPropagation()}
    >
      {contextMenu.items.map((item) => (
        <div key={item.id}>
          {item.dividerBefore && <div className="ctx-divider" />}
          <button
            type="button"
            disabled={item.disabled}
            className={`ctx-item ${item.danger ? 'is-danger' : ''}`}
            onClick={() => {
              closeContextMenu();
              item.onClick();
            }}
          >
            <span>{item.label}</span>
            {item.shortcut && <span className="ctx-shortcut">{item.shortcut}</span>}
          </button>
        </div>
      ))}
    </div>
  );
}

export function ToastOverlay() {
  const toasts = useSystemStore((s) => s.toasts);
  const dismissToast = useSystemStore((s) => s.dismissToast);

  if (toasts.length === 0) return null;

  return (
    <div className="toast-stack" aria-live="polite">
      {toasts.map((t) => (
        <div key={t.id} className="os-popover toast-card">
          <div style={{ minWidth: 0 }}>
            <div style={{ fontSize: 12.5, fontWeight: 700 }}>{t.title}</div>
            <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
              {t.message}
            </div>
          </div>
          <button
            type="button"
            className="win-tool-btn"
            onClick={() => dismissToast(t.id)}
            aria-label="알림 닫기"
          >
            <X size={13} />
          </button>
        </div>
      ))}
    </div>
  );
}
