import {
  ArrowRightLeft,
  Calculator,
  Camera,
  ClipboardList,
  CornerDownLeft,
  Eye,
  Search,
  Settings,
  Type,
} from 'lucide-react';
import React, { useEffect, useMemo, useState } from 'react';
import { listInstalledFonts } from '../../os/fonts/fontManager';
import { APP_CATEGORIES, APP_DEFINITIONS, DOCK_APPS } from '../../os/registry/apps';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { AppId, VfsNode } from '../../os/types';
import { FILE_TAG_MAP } from '../../os/vfs/fileTags';
import { formatBytes, isEncryptedNode, isImageNode } from '../../os/vfs/pathUtils';
import { AppSquircleIcon, VfsNodeGlyph } from '../ui/OsIcons';
import {
  tryConvertUnit,
  tryEvaluateScientificMath,
  type UnitConversionResult,
} from './spotlightEvaluators';

interface SettingsShortcutDef {
  tab: 'appearance' | 'wallpaper' | 'fonts' | 'security' | 'sync' | 'backup';
  title: string;
  subtitle: string;
  keywords: string[];
}

const SETTINGS_SHORTCUTS: SettingsShortcutDef[] = [
  {
    tab: 'appearance',
    title: '시스템 설정 — 외관 & 테마',
    subtitle: '다크/라이트 모드, 강조색, Dock 크기, 데스크톱 위젯',
    keywords: ['외관', '테마', '다크', '라이트', '위젯', '독', 'appearance', 'theme', 'dark', 'dock'],
  },
  {
    tab: 'wallpaper',
    title: '시스템 설정 — 배경화면',
    subtitle: 'macOS Sonoma 배경화면 프리셋 및 내 사진 적용',
    keywords: ['배경화면', '월페이퍼', '배경', 'wallpaper', 'sonoma'],
  },
  {
    tab: 'fonts',
    title: '시스템 설정 — 폰트 관리',
    subtitle: '개인 .ttf / .otf / .woff2 서체 추가 및 오피스·OS 적용',
    keywords: ['폰트', '서체', '글꼴', 'ttf', 'otf', 'woff2', 'font', 'fonts'],
  },
  {
    tab: 'security',
    title: '시스템 설정 — 보안 & 잠금화면',
    subtitle: '사용자 이름, 잠금화면 비밀번호 설정',
    keywords: ['보안', '잠금', '비밀번호', '암호', 'security', 'lock', 'passcode'],
  },
  {
    tab: 'sync',
    title: '시스템 설정 — Google Drive 동기화',
    subtitle: '실시간 클라우드 자동 동기화 및 충돌 관리',
    keywords: ['동기화', '구글', '드라이브', '클라우드', '충돌', 'sync', 'drive', 'cloud'],
  },
  {
    tab: 'backup',
    title: '시스템 설정 — 저장소 & 스냅샷 백업',
    subtitle: '폴더별 용량 대시보드, 로컬 복구 스냅샷, ZIP 백업/복원',
    keywords: ['백업', '저장소', '용량', '스냅샷', '복원', '초기화', 'zip', 'backup', 'storage', 'snapshot'],
  },
];

function extractContentSnippet(content: string, qLower: string): string | null {
  const idx = content.toLowerCase().indexOf(qLower);
  if (idx < 0) return null;
  const start = Math.max(0, idx - 36);
  const end = Math.min(content.length, idx + qLower.length + 76);
  const prefix = start > 0 ? '…' : '';
  const suffix = end < content.length ? '…' : '';
  return `${prefix}${content.slice(start, end).replace(/\s+/g, ' ').trim()}${suffix}`;
}

interface SpotlightItem {
  id: string;
  group:
    | '최고 인기 항목'
    | '단위 변환'
    | '계산기'
    | '응용 프로그램'
    | '시스템 설정 및 폰트'
    | '문서 및 파일';
  title: string;
  subtitle: string;
  kind: 'unit' | 'math' | 'app' | 'settings' | 'font' | 'file';
  appId?: AppId;
  node?: VfsNode;
  contentSnippet?: string;
  mathExpr?: string;
  mathVal?: string;
  unitResult?: UnitConversionResult;
  fontFamily?: string;
  icon: React.ReactNode;
  action: () => void;
}

export function SpotlightModal() {
  const spotlightOpen = useSystemStore((s) => s.spotlightOpen);
  const setSpotlightOpen = useSystemStore((s) => s.setSpotlightOpen);
  const setSystemFont = useSystemStore((s) => s.setSystemFont);
  const openQuickLook = useSystemStore((s) => s.openQuickLook);
  const notify = useSystemStore((s) => s.notify);
  const openApp = useWindowStore((s) => s.openApp);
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
    if (!spotlightOpen) return [];
    const items: SpotlightItem[] = [];
    const q = query.trim().toLowerCase();

    // 1. Unit Converter (e.g., "100 km to mi", "25 c to f", "512 mb to gb")
    const unitResult = tryConvertUnit(query);
    if (unitResult) {
      items.push({
        id: 'unit-convert',
        group: '단위 변환',
        title: unitResult.summary,
        subtitle: `${unitResult.category} · Enter를 눌러 결과 복사`,
        kind: 'unit',
        unitResult,
        icon: <ArrowRightLeft size={19} color="#34d399" />,
        action: () => {
          const text = `${unitResult.outputValue} ${unitResult.outputUnit}`;
          void navigator.clipboard?.writeText(text);
          notify('단위 변환 결과 복사됨', `${text} 값이 클립보드에 복사되었습니다.`, 'success');
        },
      });
    }

    // 2. Scientific Math Evaluator (e.g., "2^10 * sin(45 deg)", "= sqrt(144) + 5!")
    const mathResult = unitResult ? null : tryEvaluateScientificMath(query);
    if (mathResult !== null) {
      const cleanExpr = query.trim().replace(/^=/, '').trim();
      items.push({
        id: 'math-eval',
        group: '계산기',
        title: `${cleanExpr} = ${mathResult}`,
        subtitle: '공학용 수식 계산 · Enter를 눌러 복사',
        kind: 'math',
        mathExpr: cleanExpr,
        mathVal: mathResult,
        icon: <AppSquircleIcon appId="calculator" size={22} />,
        action: () => {
          void navigator.clipboard?.writeText(mathResult);
          notify('계산 결과 복사됨', `${mathResult} 값이 클립보드에 복사되었습니다.`, 'success');
        },
      });
    }

    // 3. Built-in Apps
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

    // 4. Direct Settings Tabs & Installed Custom Fonts Jump
    if (q) {
      for (const sc of SETTINGS_SHORTCUTS) {
        if (
          sc.title.toLowerCase().includes(q) ||
          sc.subtitle.toLowerCase().includes(q) ||
          sc.keywords.some((kw) => kw.includes(q) || q.includes(kw))
        ) {
          items.push({
            id: `settings-${sc.tab}`,
            group: '시스템 설정 및 폰트',
            title: sc.title,
            subtitle: sc.subtitle,
            kind: 'settings',
            icon: <Settings size={18} color="var(--accent)" />,
            action: () => openApp('settings', { initialTab: sc.tab }, '시스템 설정'),
          });
        }
      }

      // 4b. Spaces, Mission Control, Stage Manager & Window Layout Presets
      const winState = useWindowStore.getState();
      if (
        'mission control'.includes(q) ||
        '미션 컨트롤'.includes(q) ||
        '전체 창'.includes(q) ||
        q === 'f3'
      ) {
        items.push({
          id: 'ws-mission-control',
          group: '시스템 설정 및 폰트',
          title: 'Mission Control 열기 (F3)',
          subtitle: '모든 Spaces와 열린 창을 한눈에 보고 전환',
          kind: 'settings',
          icon: <Settings size={18} color="#38bdf8" />,
          action: () => winState.setMissionControlOpen(true),
        });
      }
      if ('stage manager'.includes(q) || '스테이지 매니저'.includes(q) || '스테이지'.includes(q)) {
        items.push({
          id: 'ws-stage-manager',
          group: '시스템 설정 및 폰트',
          title: winState.stageManagerEnabled ? 'Stage Manager 끄기' : 'Stage Manager 켜기',
          subtitle: '활성 창 집중 및 좌측 최근 창 썸네일 스트립 전환',
          kind: 'settings',
          icon: <Settings size={18} color="#34d399" />,
          action: () => winState.toggleStageManager(),
        });
      }
      for (const preset of winState.layoutPresets) {
        if (
          preset.name.toLowerCase().includes(q) ||
          preset.description.toLowerCase().includes(q) ||
          '레이아웃'.includes(q) ||
          '프리셋'.includes(q) ||
          'layout'.includes(q)
        ) {
          items.push({
            id: `ws-preset-${preset.id}`,
            group: '시스템 설정 및 폰트',
            title: `레이아웃: ${preset.name}`,
            subtitle: `${preset.description} · Enter로 즉시 적용`,
            kind: 'settings',
            icon: <Settings size={18} color="#f59e0b" />,
            action: () => winState.applyLayoutPreset(preset.id),
          });
        }
      }
      winState.spaces.forEach((sp, idx) => {
        if (
          sp.name.toLowerCase().includes(q) ||
          `space ${idx + 1}`.includes(q) ||
          `데스크톱 ${idx + 1}`.includes(q)
        ) {
          items.push({
            id: `ws-space-${sp.id}`,
            group: '시스템 설정 및 폰트',
            title: `Space ${idx + 1}: ${sp.name}`,
            subtitle: '가상 데스크톱으로 즉시 전환 (Ctrl + ←/→)',
            kind: 'settings',
            icon: <Settings size={18} color="#a78bfa" />,
            action: () => winState.switchSpace(sp.id),
          });
        }
      });

      // 4c. Clipboard History & Screen Capture Utilities
      if (
        '클립보드'.includes(q) ||
        'clipboard'.includes(q) ||
        '복사 기록'.includes(q) ||
        '히스토리'.includes(q)
      ) {
        items.push({
          id: 'util-clipboard',
          group: '시스템 설정 및 폰트',
          title: '클립보드 히스토리 매니저 (Ctrl/⌘ + Shift + V)',
          subtitle: '최근 복사한 텍스트·코드·수식 검색, 고정(Pin) 및 1클릭 재복사',
          kind: 'settings',
          icon: <ClipboardList size={18} color="#0a84ff" />,
          action: () => useSystemStore.getState().setClipboardOpen(true),
        });
      }
      if (
        '캡처'.includes(q) ||
        '스크린샷'.includes(q) ||
        '화면 캡처'.includes(q) ||
        'screenshot'.includes(q) ||
        'capture'.includes(q) ||
        '어노테이션'.includes(q)
      ) {
        items.push({
          id: 'util-capture',
          group: '시스템 설정 및 폰트',
          title: '화면 캡처 & 어노테이션 (Ctrl/⌘ + Shift + 4)',
          subtitle: '화면·창 캡처 후 화살표·형광펜·모자이크 편집 및 /Pictures 자동 저장',
          kind: 'settings',
          icon: <Camera size={18} color="#ff453a" />,
          action: () => useSystemStore.getState().setScreenCaptureOpen(true),
        });
      }

      const nodes = useVfsStore.getState().nodes;
      const installedFonts = listInstalledFonts(nodes);
      for (const font of installedFonts) {
        if (
          font.family.toLowerCase().includes(q) ||
          font.fileName.toLowerCase().includes(q) ||
          q === '폰트' ||
          q === '서체'
        ) {
          items.push({
            id: `font-${font.path}`,
            group: '시스템 설정 및 폰트',
            title: `서체: ${font.family}`,
            subtitle: `${font.format} · Enter로 시스템 폰트 관리 열기`,
            kind: 'font',
            fontFamily: font.family,
            icon: <Type size={18} color="#a78bfa" />,
            action: () => openApp('settings', { initialTab: 'fonts' }, '시스템 설정 — 폰트'),
          });
        }
      }

      // 5. VFS Filename, Tag/Star & Full-Text Content Search
      const allNodes = Object.values(nodes).filter(
        (n) => n.path !== '/' && !n.path.startsWith('/Trash/')
      );
      const nameMatches: { node: VfsNode; snippet?: string }[] = [];
      const contentMatches: { node: VfsNode; snippet: string }[] = [];

      for (const node of allNodes) {
        const tagLabels = (node.tags ?? []).map((tid) => FILE_TAG_MAP[tid].label);
        const tagHit =
          tagLabels.some((lbl) => lbl.toLowerCase().includes(q)) ||
          (Boolean(node.starred) && ('즐겨찾기'.includes(q) || 'star'.includes(q)));
        const nameHit =
          node.name.toLowerCase().includes(q) ||
          node.path.toLowerCase().includes(q) ||
          tagHit;
        let snippet: string | null = null;
        if (
          node.type === 'file' &&
          !isEncryptedNode(node) &&
          node.content &&
          !node.content.startsWith('data:') &&
          q.length >= 2
        ) {
          snippet = extractContentSnippet(node.content, q);
        }

        if (nameHit) {
          nameMatches.push({ node, snippet: snippet ?? undefined });
        } else if (snippet) {
          contentMatches.push({ node, snippet });
        }
      }

      const combinedFiles = [...nameMatches, ...contentMatches].slice(0, 14);
      for (const { node, snippet } of combinedFiles) {
        const tagPrefix =
          (node.starred ? '★ ' : '') +
          (node.tags?.length
            ? `[${node.tags.map((tid) => FILE_TAG_MAP[tid].label).join(', ')}] `
            : '');
        items.push({
          id: `file-${node.path}`,
          group: '문서 및 파일',
          title: node.name,
          subtitle: snippet
            ? `${tagPrefix}${node.path} · "${snippet}"`
            : `${tagPrefix}${node.path}`,
          kind: 'file',
          node,
          contentSnippet: snippet,
          icon: <VfsNodeGlyph node={node} size={22} />,
          action: () => openNode(node),
        });
      }
    }

    return items;
  }, [spotlightOpen, query, notify, openApp, openNode]);

  if (!spotlightOpen) return null;

  const safeIndex = Math.min(selectedIdx, Math.max(0, results.length - 1));
  const activeItem = results[safeIndex] ?? null;

  const grouped: {
    group: SpotlightItem['group'];
    entries: { item: SpotlightItem; flatIdx: number }[];
  }[] = [];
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
      <div className="os-popover mac-spotlight-panel" role="dialog" aria-label="Spotlight 검색">
        {/* Authentic macOS Spotlight Input Bar */}
        <div className="mac-spotlight-input-row">
          <Search size={22} strokeWidth={2.1} color="var(--text-secondary)" style={{ flexShrink: 0 }} />
          <input
            autoFocus
            id="spotlight-search-input"
            className="mac-spotlight-input"
            placeholder="앱, 파일 내용, 수식(2^10 * sin(45 deg)), 단위(100 km to mi) 검색"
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
                <div style={{ color: 'var(--text-muted)', fontSize: 12.5, lineHeight: 1.7 }}>
                  앱, 파일 본문, 설정 탭, 수식(<code>2^10 * sin(45 deg)</code>) 또는 단위 변환(
                  <code>100 km to mi</code>, <code>25 c to f</code>)을 입력해 보세요.
                </div>
              ) : activeItem.kind === 'unit' && activeItem.unitResult ? (
                <div className="mac-sp-preview-inner">
                  <ArrowRightLeft size={34} color="#34d399" />
                  <div style={{ fontSize: 12, color: 'var(--text-muted)', marginTop: 10 }}>
                    {activeItem.unitResult.category}
                  </div>
                  <div style={{ fontSize: 14, color: 'var(--text-secondary)', marginTop: 4 }}>
                    {activeItem.unitResult.inputLabel}
                  </div>
                  <div style={{ fontSize: 34, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 6 }}>
                    {activeItem.unitResult.outputValue}{' '}
                    <span style={{ fontSize: 20, color: 'var(--accent)' }}>
                      {activeItem.unitResult.outputUnit}
                    </span>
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
                    변환 결과 복사
                  </button>
                </div>
              ) : activeItem.kind === 'math' ? (
                <div className="mac-sp-preview-inner">
                  <Calculator size={36} color="#ff9f0a" />
                  <div style={{ fontSize: 13, color: 'var(--text-secondary)', marginTop: 12, textAlign: 'center' }}>
                    {activeItem.mathExpr}
                  </div>
                  <div style={{ fontSize: 36, fontWeight: 700, letterSpacing: '-0.03em', marginTop: 4 }}>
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
              ) : activeItem.kind === 'settings' ? (
                <div className="mac-sp-preview-inner">
                  <AppSquircleIcon appId="settings" size={76} />
                  <div style={{ fontSize: 16.5, fontWeight: 700, marginTop: 14, textAlign: 'center' }}>
                    {activeItem.title}
                  </div>
                  <div style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 6, textAlign: 'center', maxWidth: 260, lineHeight: 1.5 }}>
                    {activeItem.subtitle}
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
                    설정 탭 바로 열기
                  </button>
                </div>
              ) : activeItem.kind === 'font' && activeItem.fontFamily ? (
                <div className="mac-sp-preview-inner">
                  <Type size={36} color="#a78bfa" />
                  <div style={{ fontSize: 16, fontWeight: 700, marginTop: 10 }}>
                    {activeItem.fontFamily}
                  </div>
                  <div
                    style={{
                      marginTop: 12,
                      padding: '12px 14px',
                      borderRadius: 10,
                      background: 'var(--surface-panel)',
                      border: '1px solid var(--border-subtle)',
                      fontFamily: `"${activeItem.fontFamily}", sans-serif`,
                      fontSize: 18,
                      textAlign: 'center',
                      width: '100%',
                    }}
                  >
                    다람쥐 헌 쳇바퀴에 타고파 · AetherOS 123
                  </div>
                  <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
                    <button
                      type="button"
                      className="os-btn os-btn-primary"
                      onClick={() => {
                        setSystemFont(activeItem.fontFamily!);
                        notify('시스템 서체 변경됨', `'${activeItem.fontFamily}' 서체가 OS 전체에 적용되었습니다.`, 'success');
                        setSpotlightOpen(false);
                      }}
                    >
                      OS UI 폰트로 적용
                    </button>
                    <button
                      type="button"
                      className="os-btn"
                      onClick={() => {
                        activeItem.action();
                        setSpotlightOpen(false);
                      }}
                    >
                      폰트 관리
                    </button>
                  </div>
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
                  {activeItem.contentSnippet ? (
                    <pre className="mac-sp-snippet">{activeItem.contentSnippet}</pre>
                  ) : (
                    !isEncryptedNode(activeItem.node) &&
                    activeItem.node.type === 'file' &&
                    activeItem.node.content &&
                    !activeItem.node.content.startsWith('data:') && (
                      <pre className="mac-sp-snippet">
                        {activeItem.node.content.slice(0, 260)}
                      </pre>
                    )
                  )}
                  <div style={{ display: 'flex', gap: 8, marginTop: 12 }}>
                    <button
                      type="button"
                      className="os-btn os-btn-primary"
                      onClick={() => {
                        activeItem.action();
                        setSpotlightOpen(false);
                      }}
                    >
                      열기
                    </button>
                    <button
                      type="button"
                      className="os-btn"
                      onClick={() => {
                        const targetPath = activeItem.node!.path;
                        setSpotlightOpen(false);
                        openQuickLook(targetPath);
                      }}
                    >
                      <Eye size={13} />
                      <span>훑어보기</span>
                    </button>
                  </div>
                </div>
              ) : null}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
