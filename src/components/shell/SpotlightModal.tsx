import { Calculator, CornerDownLeft, Search } from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { APP_CATEGORIES, APP_DEFINITIONS, DOCK_APPS } from '../../os/registry/apps';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { AppId, VfsNode } from '../../os/types';
import { formatBytes, isEncryptedNode, isImageNode } from '../../os/vfs/pathUtils';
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

interface SpotlightItem {
  id: string;
  group: '최고 인기 항목' | '계산기' | '응용 프로그램' | '문서 및 파일';
  title: string;
  subtitle: string;
  kind: 'math' | 'app' | 'file';
  appId?: AppId;
  node?: VfsNode;
  mathExpr?: string;
  mathVal?: string;
  icon: React.ReactNode;
  action: () => void;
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
      if (
        ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') ||
        (e.altKey && e.code === 'Space')
      ) {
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

  const results = useMemo<SpotlightItem[]>(() => {
    const items: SpotlightItem[] = [];
    const q = query.trim().toLowerCase();

    const mathResult = tryEvaluateMath(query);
    if (mathResult !== null) {
      items.push({
        id: 'math-eval',
        group: '계산기',
        title: `${query.trim().replace(/^=/, '').trim()} = ${mathResult}`,
        subtitle: '계산기 · Enter를 눌러 복사',
        kind: 'math',
        mathExpr: query.trim().replace(/^=/, '').trim(),
        mathVal: mathResult,
        icon: <AppSquircleIcon appId="calculator" size={22} />,
        action: () => {
          void navigator.clipboard?.writeText(mathResult);
          notify('계산 결과 복사됨', `${mathResult} 값이 클립보드에 복사되었습니다.`, 'success');
        },
      });
    }

    const matchedApps = DOCK_APPS.filter((id) => {
      if (!q) return true;
      const def = APP_DEFINITIONS[id];
      return (
        def.name.toLowerCase().includes(q) ||
        def.shortName.toLowerCase().includes(q) ||
        def.subtitle.toLowerCase().includes(q) ||
        id.includes(q)
      );
    });

    matchedApps.forEach((appId, i) => {
      const def = APP_DEFINITIONS[appId];
      items.push({
        id: `app-${appId}`,
        group: q && i === 0 && items.length === 0 ? '최고 인기 항목' : '응용 프로그램',
        title: def.name,
        subtitle: def.subtitle,
        kind: 'app',
        appId,
        icon: <AppSquircleIcon appId={appId} size={22} />,
        action: () => openApp(appId),
      });
    });

    if (q) {
      const files = searchNodes(q);
      for (const node of files.slice(0, 12)) {
        items.push({
          id: `file-${node.path}`,
          group: '문서 및 파일',
          title: node.name,
          subtitle: node.path,
          kind: 'file',
          node,
          icon: <VfsNodeGlyph node={node} size={22} />,
          action: () => openNode(node),
        });
      }
    }

    return items;
  }, [query, notify, openApp, searchNodes, openNode]);

  if (!spotlightOpen) return null;

  const safeIndex = Math.min(selectedIdx, Math.max(0, results.length - 1));
  const activeItem = results[safeIndex] ?? null;

  // Group items while preserving original flat index for keyboard nav
  const grouped: { group: SpotlightItem['group']; entries: { item: SpotlightItem; flatIdx: number }[] }[] = [];
  results.forEach((item, flatIdx) => {
    const existing = grouped.find((g) => g.group === item.group);
    if (existing) existing.entries.push({ item, flatIdx });
    else grouped.push({ group: item.group, entries: [{ item, flatIdx }] });
  });

  const showTwoPane = query.trim().length > 0 || results.length > 0;

  return (
    <div
      className="spotlight-backdrop mac-spotlight-backdrop"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setSpotlightOpen(false);
      }}
    >
      <div className="os-popover mac-spotlight-panel lg-reactive" role="dialog" aria-label="Spotlight 검색">
        {/* Authentic macOS Spotlight Input Bar */}
        <div className="mac-spotlight-input-row">
          <Search size={22} strokeWidth={2.1} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
          <input
            autoFocus
            id="spotlight-search-input"
            className="mac-spotlight-input"
            placeholder="Spotlight 검색"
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
              } else if (e.key === 'Enter' && activeItem) {
                e.preventDefault();
                activeItem.action();
                setSpotlightOpen(false);
              }
            }}
          />
          {activeItem && (
            <div className="mac-spotlight-top-badge">
              {activeItem.icon}
              <span>{activeItem.title}</span>
            </div>
          )}
        </div>

        {/* Authentic Two-Pane macOS Spotlight Results + Preview */}
        {showTwoPane && (
          <div className="mac-spotlight-body">
            <div className="mac-spotlight-list">
              {results.length === 0 ? (
                <div style={{ padding: '32px 16px', textAlign: 'center', color: 'var(--text-muted)', fontSize: 13 }}>
                  일치하는 항목이 없습니다
                </div>
              ) : (
                grouped.map((sec) => (
                  <div key={sec.group} className="mac-sp-section">
                    <div className="mac-sp-section-title">{sec.group}</div>
                    {sec.entries.map(({ item, flatIdx }) => (
                      <button
                        key={item.id}
                        type="button"
                        className={`mac-sp-item ${flatIdx === safeIndex ? 'is-selected' : ''}`}
                        onMouseEnter={() => setSelectedIdx(flatIdx)}
                        onClick={() => {
                          item.action();
                          setSpotlightOpen(false);
                        }}
                      >
                        {item.icon}
                        <span className="mac-sp-item-title">{item.title}</span>
                        {flatIdx === safeIndex && <CornerDownLeft size={12} style={{ opacity: 0.85, flexShrink: 0 }} />}
                      </button>
                    ))}
                  </div>
                ))
              )}
            </div>

            {/* Right Live Preview Column */}
            <div className="mac-spotlight-preview">
              {!activeItem ? (
                <div style={{ color: 'var(--text-muted)', fontSize: 12.5 }}>
                  앱 이름, 파일명 또는 수식(예: <code>128 * 24</code>)을 입력해 보세요.
                </div>
              ) : activeItem.kind === 'math' ? (
                <div className="mac-sp-preview-inner">
                  <Calculator size={36} color="#ff9f0a" />
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 12 }}>
                    {activeItem.mathExpr}
                  </div>
                  <div style={{ fontSize: 38, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 4 }}>
                    = {activeItem.mathVal}
                  </div>
                  <button
                    type="button"
                    className="os-btn os-btn-primary"
                    style={{ marginTop: 18 }}
                    onClick={() => {
                      activeItem.action();
                      setSpotlightOpen(false);
                    }}
                  >
                    클립보드에 복사
                  </button>
                </div>
              ) : activeItem.kind === 'app' && activeItem.appId ? (
                <div className="mac-sp-preview-inner">
                  <AppSquircleIcon appId={activeItem.appId} size={84} />
                  <div style={{ fontSize: 18, fontWeight: 700, marginTop: 14 }}>
                    {APP_DEFINITIONS[activeItem.appId].name}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 4, textAlign: 'center', maxWidth: 260, lineHeight: 1.5 }}>
                    {APP_DEFINITIONS[activeItem.appId].subtitle}
                  </div>
                  <div className="mac-sp-meta-row">
                    <span>종류</span>
                    <strong>
                      {APP_CATEGORIES.find((c) => c.id === APP_DEFINITIONS[activeItem.appId!].category)?.label ?? '응용 프로그램'}
                    </strong>
                  </div>
                  <button
                    type="button"
                    className="os-btn os-btn-primary"
                    style={{ marginTop: 16 }}
                    onClick={() => {
                      activeItem.action();
                      setSpotlightOpen(false);
                    }}
                  >
                    응용 프로그램 열기
                  </button>
                </div>
              ) : activeItem.node ? (
                <div className="mac-sp-preview-inner">
                  {isImageNode(activeItem.node) && activeItem.node.content ? (
                    <img
                      src={activeItem.node.content}
                      alt={activeItem.node.name}
                      style={{
                        maxWidth: '100%',
                        maxHeight: 140,
                        borderRadius: 10,
                        objectFit: 'contain',
                        boxShadow: '0 6px 18px rgba(0,0,0,0.25)',
                      }}
                    />
                  ) : (
                    <VfsNodeGlyph node={activeItem.node} size={74} />
                  )}
                  <div style={{ fontSize: 15, fontWeight: 700, marginTop: 12, textAlign: 'center', wordBreak: 'break-all' }}>
                    {activeItem.node.name}
                  </div>
                  <div style={{ fontSize: 11.5, color: 'var(--text-secondary)', marginTop: 3 }}>
                    {activeItem.node.path}
                  </div>
                  <div className="mac-sp-meta-row">
                    <span>크기</span>
                    <strong>{formatBytes(activeItem.node.size)}</strong>
                  </div>
                  {!isEncryptedNode(activeItem.node) &&
                    activeItem.node.type === 'file' &&
                    activeItem.node.content &&
                    !activeItem.node.content.startsWith('data:') && (
                      <pre className="mac-sp-snippet">
                        {activeItem.node.content.slice(0, 260)}
                      </pre>
                    )}
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
