import { Search } from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import {
  ALL_APPS,
  APP_CATEGORIES,
  APP_DEFINITIONS,
  type AppCategoryId,
} from '../../os/registry/apps';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { AppId } from '../../os/types';
import { AppSquircleIcon } from '../ui/OsIcons';

export function LaunchpadOverlay() {
  const open = useSystemStore((s) => s.startMenuOpen);
  const setOpen = useSystemStore((s) => s.setStartMenuOpen);
  const openApp = useWindowStore((s) => s.openApp);

  const [query, setQuery] = useState('');
  const [category, setCategory] = useState<'all' | AppCategoryId>('all');

  useEffect(() => {
    if (!open) {
      setQuery('');
      setCategory('all');
      return;
    }
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, setOpen]);

  const filteredApps = useMemo(() => {
    const q = query.trim().toLowerCase();
    return ALL_APPS.filter((id) => {
      const def = APP_DEFINITIONS[id];
      if (category !== 'all' && def.category !== category) return false;
      if (!q) return true;
      return (
        def.name.toLowerCase().includes(q) ||
        def.shortName.toLowerCase().includes(q) ||
        def.subtitle.toLowerCase().includes(q) ||
        id.includes(q)
      );
    });
  }, [category, query]);

  if (!open) return null;

  const launch = (appId: AppId) => {
    setOpen(false);
    openApp(appId);
  };

  return (
    <div
      id="mac-launchpad"
      className="mac-launchpad-backdrop"
      role="dialog"
      aria-label="Launchpad"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) setOpen(false);
      }}
    >
      <div className="mac-launchpad-inner" onMouseDown={(e) => e.stopPropagation()}>
        {/* macOS Tahoe Liquid Glass Search Bar */}
        <div className="mac-lp-search lg-reactive">
          <Search size={15} color="rgba(255,255,255,0.75)" />
          <input
            autoFocus
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="검색"
            aria-label="Launchpad 앱 검색"
          />
          {query && (
            <button
              type="button"
              onClick={() => setQuery('')}
              style={{
                border: 'none',
                background: 'rgba(255,255,255,0.18)',
                color: '#fff',
                width: 18,
                height: 18,
                borderRadius: '50%',
                fontSize: 10,
                cursor: 'pointer',
              }}
            >
              ✕
            </button>
          )}
        </div>

        {/* Category Filter Pills */}
        <div className="mac-lp-chips">
          <button
            type="button"
            className={`mac-lp-chip ${category === 'all' ? 'is-selected' : ''}`}
            onClick={() => setCategory('all')}
          >
            전체 ({ALL_APPS.length})
          </button>
          {APP_CATEGORIES.map((cat) => {
            const count = ALL_APPS.filter((id) => APP_DEFINITIONS[id].category === cat.id).length;
            return (
              <button
                key={cat.id}
                type="button"
                className={`mac-lp-chip ${category === cat.id ? 'is-selected' : ''}`}
                onClick={() => setCategory(cat.id)}
              >
                {cat.label} ({count})
              </button>
            );
          })}
        </div>

        {/* App Icon Grid */}
        {filteredApps.length === 0 ? (
          <div style={{ padding: '60px 20px', color: 'rgba(255,255,255,0.72)', fontSize: 15 }}>
            일치하는 응용 프로그램이 없습니다.
          </div>
        ) : (
          <div className="mac-lp-grid">
            {filteredApps.map((appId) => {
              const def = APP_DEFINITIONS[appId];
              return (
                <button
                  key={appId}
                  type="button"
                  className="mac-lp-tile"
                  onClick={() => launch(appId)}
                >
                  <div className="mac-lp-icon-box">
                    <AppSquircleIcon appId={appId} size={66} />
                  </div>
                  <span className="mac-lp-label">{def.shortName}</span>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
