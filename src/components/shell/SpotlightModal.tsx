import { Calculator, CornerDownLeft, Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { APP_DEFINITIONS, DOCK_APPS } from '../../os/registry/apps';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import { AppSquircleIcon, VfsNodeGlyph } from '../ui/OsIcons';

function tryEvaluateMath(raw: string): string | null {
  const expr = raw.trim().replace(/^=/, '').trim();
  if (!expr) return null;
  if (!/^[0-9+\-*/().%\s]+$/.test(expr)) return null;
  if (!/[+\-*/%]/.test(expr) && !raw.trim().startsWith('=')) return null;
  try {
    const fn = new Function(`return (${expr})`);
    const val = fn();
    if (typeof val === 'number' && Number.isFinite(val)) {
      return Number.isInteger(val) ? String(val) : Number(val.toFixed(8)).toString();
    }
    return null;
  } catch {
    return null;
  }
}

export function SpotlightModal() {
  const spotlightOpen = useSystemStore((s) => s.spotlightOpen);
  const setSpotlightOpen = useSystemStore((s) => s.setSpotlightOpen);
  const notify = useSystemStore((s) => s.notify);
  const openApp = useWindowStore((s) => s.openApp);
  const searchNodes = useVfsStore((s) => s.searchNodes);
  const openNode = useVfsStore((s) => s.openNode);

  const [query, setQuery] = useState('');
  const [selectedIdx, setSelectedIdx] = useState(0);

  useEffect(() => {
    const onGlobalKey = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setSpotlightOpen(!useSystemStore.getState().spotlightOpen);
        setQuery('');
        setSelectedIdx(0);
      } else if (e.key === 'Escape' && useSystemStore.getState().spotlightOpen) {
        setSpotlightOpen(false);
      }
    };
    window.addEventListener('keydown', onGlobalKey);
    return () => window.removeEventListener('keydown', onGlobalKey);
  }, [setSpotlightOpen]);

  const results = useMemo(() => {
    const items: {
      id: string;
      title: string;
      subtitle: string;
      icon: React.ReactNode;
      action: () => void;
    }[] = [];

    const mathResult = tryEvaluateMath(query);
    if (mathResult !== null) {
      items.push({
        id: 'math-eval',
        title: `= ${mathResult}`,
        subtitle: 'Enter를 눌러 결과를 클립보드에 복사',
        icon: (
          <span
            className="app-squircle"
            style={{ width: 34, height: 34, background: 'var(--accent)' }}
          >
            <Calculator size={18} />
          </span>
        ),
        action: () => {
          void navigator.clipboard?.writeText(mathResult);
          notify('계산 결과 복사됨', `${mathResult} 값이 클립보드에 복사되었습니다.`, 'success');
        },
      });
    }

    const q = query.trim().toLowerCase();
    const matchedApps = DOCK_APPS.filter((id) => {
      if (!q) return true;
      const def = APP_DEFINITIONS[id];
      return (
        def.name.toLowerCase().includes(q) ||
        def.subtitle.toLowerCase().includes(q) ||
        id.includes(q)
      );
    });

    for (const appId of matchedApps) {
      const def = APP_DEFINITIONS[appId];
      items.push({
        id: `app-${appId}`,
        title: def.name,
        subtitle: def.subtitle,
        icon: <AppSquircleIcon appId={appId} size={34} />,
        action: () => openApp(appId),
      });
    }

    if (q) {
      const files = searchNodes(q);
      for (const node of files) {
        items.push({
          id: `file-${node.path}`,
          title: node.name,
          subtitle: node.path,
          icon: <VfsNodeGlyph node={node} size={34} />,
          action: () => openNode(node),
        });
      }
    }

    return items;
  }, [query, notify, openApp, searchNodes, openNode]);

  if (!spotlightOpen) return null;

  const safeIndex = Math.min(selectedIdx, Math.max(0, results.length - 1));

  return (
    <div
      className="spotlight-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setSpotlightOpen(false);
      }}
    >
      <div className="os-popover spotlight-panel" role="dialog" aria-label="Spotlight 빠른 실행">
        <div className="spotlight-input-row">
          <Search size={19} color="var(--accent)" />
          <input
            autoFocus
            id="spotlight-search-input"
            className="spotlight-input"
            placeholder="앱 실행, 파일 검색 또는 수식 입력 (예: = 128 * 24)..."
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIdx(0);
            }}
            onKeyDown={(e) => {
              if (e.key === 'ArrowDown') {
                e.preventDefault();
                setSelectedIdx((i) => (results.length ? (i + 1) % results.length : 0));
              } else if (e.key === 'ArrowUp') {
                e.preventDefault();
                setSelectedIdx((i) =>
                  results.length ? (i - 1 + results.length) % results.length : 0
                );
              } else if (e.key === 'Enter' && results[safeIndex]) {
                e.preventDefault();
                results[safeIndex].action();
                setSpotlightOpen(false);
              }
            }}
          />
          <kbd
            style={{
              fontSize: 11,
              padding: '3px 7px',
              borderRadius: 5,
              background: 'var(--surface-panel-active)',
              color: 'var(--text-secondary)',
              fontFamily: 'var(--font-mono)',
            }}
          >
            ESC
          </kbd>
        </div>

        <div className="spotlight-results">
          {results.length === 0 ? (
            <div
              style={{
                padding: '26px 16px',
                textAlign: 'center',
                color: 'var(--text-muted)',
                fontSize: 13,
              }}
            >
              일치하는 앱이나 파일이 없습니다
            </div>
          ) : (
            results.map((item, idx) => (
              <button
                key={item.id}
                type="button"
                className={`spotlight-item ${idx === safeIndex ? 'is-selected' : ''}`}
                onMouseEnter={() => setSelectedIdx(idx)}
                onClick={() => {
                  item.action();
                  setSpotlightOpen(false);
                }}
              >
                {item.icon}
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13.5, fontWeight: 600 }}>{item.title}</div>
                  <div
                    style={{
                      fontSize: 11.5,
                      color: 'var(--text-secondary)',
                      overflow: 'hidden',
                      textOverflow: 'ellipsis',
                      whiteSpace: 'nowrap',
                    }}
                  >
                    {item.subtitle}
                  </div>
                </div>
                {idx === safeIndex && <CornerDownLeft size={14} opacity={0.55} />}
              </button>
            ))
          )}
        </div>
      </div>
    </div>
  );
}
