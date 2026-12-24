import { useId } from 'react';
import {
  BookOpen,
  Box,
  Code2,
  Database,
  FileArchive,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  Film,
  Gamepad2,
  Kanban,
  Lock,
  Music,
  Paintbrush,
  PenTool,
  QrCode,
  Shapes,
  ShieldCheck,
  Table2,
  Type,
} from 'lucide-react';
import { APP_DEFINITIONS } from '../../os/registry/apps';
import type { AppId, VfsNode } from '../../os/types';
import {
  getExtension,
  is3dModelNode,
  isAudioOrVideoNode,
  isBlockNoteNode,
  isDocxNode,
  isEncryptedNode,
  isExcalidrawNode,
  isFontNode,
  isHwpNode,
  isImageNode,
  isNotebookNode,
  isPptxNode,
  isSqliteNode,
  isSwfNode,
  isXlsxNode,
} from '../../os/vfs/pathUtils';

/** Authentic macOS Finder smiling face squircle */
function FinderIconSvg({ size }: { size: number }) {
  const uid = useId();
  const idL = `mac-finder-l-${uid}`;
  const idR = `mac-finder-r-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={idL} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#4cc2ff" />
          <stop offset="100%" stopColor="#1b73f5" />
        </linearGradient>
        <linearGradient id={idR} x1="32" y1="0" x2="64" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#f5fbff" />
          <stop offset="100%" stopColor="#cbe8ff" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14.5" fill={`url(#${idL})`} />
      <path d="M35 0H49.5C57.5 0 64 6.5 64 14.5V49.5C64 57.5 57.5 64 49.5 64H30C27.5 50 28.5 40 31.5 34.5H26.5C28.5 23 31 11 35 0Z" fill={`url(#${idR})`} />
      <path d="M35 0C31 11 28.5 23 26.5 34.5H31.5C29 41.5 28 51 30 64" stroke="#0c4a9e" strokeOpacity="0.22" strokeWidth="1.8" />
      <rect x="19" y="21" width="3.8" height="8.5" rx="1.9" fill="#1e293b" />
      <rect x="42" y="21" width="3.8" height="8.5" rx="1.9" fill="#1e293b" />
      <path d="M16.5 42.5C22.5 49.5 41.5 49.5 47.5 42.5" stroke="#1e293b" strokeWidth="3.2" strokeLinecap="round" />
    </svg>
  );
}

/** Authentic macOS Launchpad 3x3 colorful grid squircle */
export function LaunchpadDockIcon({ size = 48 }: { size?: number }) {
  const uid = useId();
  const bgId = `mac-lp-bg-${uid}`;
  const colors = [
    '#ff5f57', '#ff9f0a', '#ffd60a',
    '#34c759', '#32ade6', '#007aff',
    '#5856d6', '#af52de', '#ff2d55',
  ];
  return (
    <span className="mac-icon-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={bgId} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#ffffff" />
            <stop offset="100%" stopColor="#dce4f0" />
          </linearGradient>
        </defs>
        <rect width="64" height="64" rx="14.5" fill={`url(#${bgId})`} />
        {colors.map((c, i) => {
          const col = i % 3;
          const row = Math.floor(i / 3);
          return (
            <rect
              key={c}
              x={12 + col * 14.5}
              y={12 + row * 14.5}
              width="11"
              height="11"
              rx="3"
              fill={c}
            />
          );
        })}
      </svg>
    </span>
  );
}

/** Live macOS Calendar icon with real weekday & day number */
function CalendarIconSvg({ size }: { size: number }) {
  const uid = useId();
  const bgId = `mac-cal-bg-${uid}`;
  const now = new Date();
  const weekdays = ['일요일', '월요일', '화요일', '수요일', '목요일', '금요일', '토요일'];
  const weekday = weekdays[now.getDay()];
  const day = now.getDate();

  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#ffffff" />
          <stop offset="100%" stopColor="#f1f5f9" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14.5" fill={`url(#${bgId})`} />
      <text
        x="32"
        y="21"
        textAnchor="middle"
        fill="#ef4444"
        fontSize="10.5"
        fontWeight="700"
        fontFamily="var(--font-sans)"
      >
        {weekday}
      </text>
      <text
        x="32"
        y="50"
        textAnchor="middle"
        fill="#111827"
        fontSize="30"
        fontWeight="600"
        fontFamily="var(--font-sans)"
        letterSpacing="-1"
      >
        {day}
      </text>
    </svg>
  );
}

/** Authentic macOS Notes yellow-header notepad */
function NotesIconSvg({ size }: { size: number }) {
  const uid = useId();
  const topId = `mac-notes-top-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={topId} x1="0" y1="0" x2="0" y2="20" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#fddc47" />
          <stop offset="100%" stopColor="#f5b800" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14.5" fill="#fffdf7" />
      <path d="M0 14.5C0 6.5 6.5 0 14.5 0H49.5C57.5 0 64 6.5 64 14.5V20H0V14.5Z" fill={`url(#${topId})`} />
      <line x1="0" y1="20.5" x2="64" y2="20.5" stroke="#d97706" strokeOpacity="0.35" strokeWidth="1" />
      <line x1="0" y1="24" x2="64" y2="24" stroke="#cbd5e1" strokeDasharray="2 2" strokeWidth="1" />
      <line x1="8" y1="34" x2="56" y2="34" stroke="#e2e8f0" strokeWidth="1.2" />
      <line x1="8" y1="44" x2="56" y2="44" stroke="#e2e8f0" strokeWidth="1.2" />
      <line x1="8" y1="54" x2="42" y2="54" stroke="#e2e8f0" strokeWidth="1.2" />
    </svg>
  );
}

/** Authentic Apple Photos rainbow flower pinwheel */
function PhotosIconSvg({ size }: { size: number }) {
  const petals = [
    { angle: 0, color: '#ff9500' },
    { angle: 45, color: '#ffcc00' },
    { angle: 90, color: '#34c759' },
    { angle: 135, color: '#30b0c7' },
    { angle: 180, color: '#007aff' },
    { angle: 225, color: '#5856d6' },
    { angle: 270, color: '#af52de' },
    { angle: 315, color: '#ff3b30' },
  ];
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="14.5" fill="#ffffff" />
      <g transform="translate(32 32)">
        {petals.map((p) => (
          <rect
            key={p.angle}
            x="-5.5"
            y="-22"
            width="11"
            height="19"
            rx="5.5"
            fill={p.color}
            fillOpacity="0.86"
            transform={`rotate(${p.angle})`}
          />
        ))}
      </g>
    </svg>
  );
}

/** Authentic macOS System Settings metallic precision gears */
function SettingsIconSvg({ size }: { size: number }) {
  const uid = useId();
  const bgId = `mac-set-bg-${uid}`;
  const gearId = `mac-set-gear-${uid}`;
  const teeth = Array.from({ length: 12 }, (_, i) => i * 30);
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={bgId} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#d1d5db" />
          <stop offset="100%" stopColor="#6b7280" />
        </linearGradient>
        <radialGradient id={gearId} cx="50%" cy="40%" r="55%">
          <stop offset="0%" stopColor="#f8fafc" />
          <stop offset="100%" stopColor="#94a3b8" />
        </radialGradient>
      </defs>
      <rect width="64" height="64" rx="14.5" fill={`url(#${bgId})`} />
      <circle cx="32" cy="32" r="22" fill="#374151" fillOpacity="0.35" />
      <g transform="translate(32 32)">
        {teeth.map((deg) => (
          <rect
            key={deg}
            x="-2.8"
            y="-22"
            width="5.6"
            height="7"
            rx="1.4"
            fill={`url(#${gearId})`}
            transform={`rotate(${deg})`}
          />
        ))}
        <circle r="17" fill={`url(#${gearId})`} />
        <circle r="10.5" fill="#4b5563" />
        <circle r="6" fill="#e2e8f0" />
        <circle r="2.6" fill="#334155" />
      </g>
    </svg>
  );
}

/** Authentic macOS Terminal icon */
function TerminalIconSvg({ size }: { size: number }) {
  const uid = useId();
  const rimId = `mac-term-rim-${uid}`;
  const inId = `mac-term-in-${uid}`;
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <defs>
        <linearGradient id={rimId} x1="0" y1="0" x2="0" y2="64" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#94a3b8" />
          <stop offset="100%" stopColor="#334155" />
        </linearGradient>
        <linearGradient id={inId} x1="0" y1="4" x2="0" y2="60" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#262930" />
          <stop offset="100%" stopColor="#111317" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="14.5" fill={`url(#${rimId})`} />
      <rect x="3" y="3" width="58" height="58" rx="12" fill={`url(#${inId})`} />
      <path d="M15 21L25 29L15 37" stroke="#f8fafc" strokeWidth="3.6" strokeLinecap="round" strokeLinejoin="round" />
      <line x1="29" y1="37" x2="41" y2="37" stroke="#f8fafc" strokeWidth="3.6" strokeLinecap="round" />
    </svg>
  );
}

/** Authentic macOS Calculator icon */
function CalculatorIconSvg({ size }: { size: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
      <rect width="64" height="64" rx="14.5" fill="#22242a" />
      <rect x="9" y="9" width="46" height="12" rx="4" fill="#333740" />
      <text x="50" y="18.5" textAnchor="end" fill="#f8fafc" fontSize="9.5" fontWeight="600" fontFamily="var(--font-mono)">
        128
      </text>
      {[0, 1, 2].map((r) =>
        [0, 1, 2, 3].map((c) => {
          const isOp = c === 3;
          return (
            <circle
              key={`${r}-${c}`}
              cx={14.5 + c * 11.6}
              cy={30 + r * 11.2}
              r="4.5"
              fill={isOp ? '#ff9f0a' : r === 0 ? '#64748b' : '#475569'}
            />
          );
        })
      )}
    </svg>
  );
}

/** Glossy macOS Dock Folder (Downloads / Documents) */
export function DockFolderIcon({ size = 48 }: { size?: number }) {
  const uid = useId();
  const backId = `mac-fld-back-${uid}`;
  const frontId = `mac-fld-front-${uid}`;
  return (
    <span className="mac-icon-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={backId} x1="0" y1="8" x2="0" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#66c8ff" />
            <stop offset="100%" stopColor="#1e88e5" />
          </linearGradient>
          <linearGradient id={frontId} x1="0" y1="18" x2="0" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#89d8ff" />
            <stop offset="100%" stopColor="#2b95f6" />
          </linearGradient>
        </defs>
        <path d="M6 15C6 11.7 8.7 9 12 9H24.5L30 15H52C55.3 15 58 17.7 58 21V50C58 53.3 55.3 56 52 56H12C8.7 56 6 53.3 6 50V15Z" fill={`url(#${backId})`} />
        <rect x="6" y="19" width="52" height="37" rx="6" fill={`url(#${frontId})`} />
        <path d="M32 28V43M32 43L26 37M32 43L38 37" stroke="#0c4a6e" strokeOpacity="0.45" strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
      </svg>
    </span>
  );
}

export function AppSquircleIcon({ appId, size = 44 }: { appId: AppId; size?: number }) {
  if (appId === 'files') {
    return (
      <span className="mac-icon-wrap" style={{ width: size, height: size }}>
        <FinderIconSvg size={size} />
      </span>
    );
  }
  if (appId === 'calendar') {
    return (
      <span className="mac-icon-wrap" style={{ width: size, height: size }}>
        <CalendarIconSvg size={size} />
      </span>
    );
  }
  if (appId === 'notes') {
    return (
      <span className="mac-icon-wrap" style={{ width: size, height: size }}>
        <NotesIconSvg size={size} />
      </span>
    );
  }
  if (appId === 'media') {
    return (
      <span className="mac-icon-wrap" style={{ width: size, height: size }}>
        <PhotosIconSvg size={size} />
      </span>
    );
  }
  if (appId === 'settings') {
    return (
      <span className="mac-icon-wrap" style={{ width: size, height: size }}>
        <SettingsIconSvg size={size} />
      </span>
    );
  }
  if (appId === 'terminal') {
    return (
      <span className="mac-icon-wrap" style={{ width: size, height: size }}>
        <TerminalIconSvg size={size} />
      </span>
    );
  }
  if (appId === 'calculator') {
    return (
      <span className="mac-icon-wrap" style={{ width: size, height: size }}>
        <CalculatorIconSvg size={size} />
      </span>
    );
  }

  const def = APP_DEFINITIONS[appId];
  const iconSize = Math.round(size * 0.5);

  const gradientMap: Partial<Record<AppId, string>> = {
    hwp: 'linear-gradient(155deg, #38bdf8 0%, #2563eb 55%, #1d4ed8 100%)',
    word: 'linear-gradient(155deg, #4f8ff7 0%, #1d4ed8 60%, #1e3a8a 100%)',
    excel: 'linear-gradient(155deg, #34d399 0%, #16a34a 55%, #166534 100%)',
    powerpoint: 'linear-gradient(155deg, #fb923c 0%, #ea580c 55%, #9a3412 100%)',
    editor: 'linear-gradient(155deg, #38bdf8 0%, #0284c7 55%, #0f172a 100%)',
    viewer: 'linear-gradient(155deg, #2dd4bf 0%, #0f766e 100%)',
    blocknote: 'linear-gradient(155deg, #f8fafc 0%, #e2e8f0 100%)',
    kanban: 'linear-gradient(155deg, #38bdf8 0%, #0369a1 100%)',
    excalidraw: 'linear-gradient(155deg, #818cf8 0%, #4f46e5 100%)',
    photostudio: 'linear-gradient(155deg, #22d3ee 0%, #0284c7 60%, #1e3a8a 100%)',
    whiteboard: 'linear-gradient(155deg, #fb923c 0%, #e11d48 100%)',
    converter: 'linear-gradient(155deg, #fbbf24 0%, #d97706 60%, #78350f 100%)',
    ruffle: 'linear-gradient(155deg, #f59e0b 0%, #b45309 100%)',
    sqlite: 'linear-gradient(155deg, #38bdf8 0%, #0369a1 60%, #0c4a6e 100%)',
    python: 'linear-gradient(155deg, #3776ab 0%, #2563eb 52%, #eab308 100%)',
    viewer3d: 'linear-gradient(155deg, #6366f1 0%, #2563eb 55%, #06b6d4 100%)',
    qrstudio: 'linear-gradient(155deg, #10b981 0%, #0f766e 60%, #0f172a 100%)',
    cyberchef: 'linear-gradient(155deg, #34d399 0%, #047857 60%, #064e3b 100%)',
  };

  const fgColor = appId === 'blocknote' ? '#0f172a' : '#ffffff';

  const renderGlyph = () => {
    switch (appId) {
      case 'hwp':
        return (
          <span style={{ fontWeight: 800, fontSize: Math.round(size * 0.5), lineHeight: 1, letterSpacing: '-0.04em' }}>
            한
          </span>
        );
      case 'word':
      case 'excel':
      case 'powerpoint': {
        const letter = appId === 'word' ? 'W' : appId === 'excel' ? 'X' : 'P';
        return (
          <span style={{ fontWeight: 800, fontSize: Math.round(size * 0.48), lineHeight: 1, letterSpacing: '-0.03em' }}>
            {letter}
          </span>
        );
      }
      case 'python':
        return (
          <span style={{ fontWeight: 800, fontSize: Math.round(size * 0.42), lineHeight: 1, letterSpacing: '-0.04em' }}>
            Py
          </span>
        );
      case 'viewer3d':
        return <Box size={iconSize} strokeWidth={2.1} />;
      case 'qrstudio':
        return <QrCode size={iconSize} strokeWidth={2.1} />;
      case 'editor':
        return <Code2 size={iconSize} strokeWidth={2.2} />;
      case 'kanban':
        return <Kanban size={iconSize} strokeWidth={2.1} />;
      case 'blocknote':
        return <BookOpen size={iconSize} strokeWidth={2.1} />;
      case 'viewer':
        return <Table2 size={iconSize} strokeWidth={2.1} />;
      case 'whiteboard':
        return <PenTool size={iconSize} strokeWidth={2.1} />;
      case 'excalidraw':
        return <Shapes size={iconSize} strokeWidth={2.1} />;
      case 'photostudio':
        return <Paintbrush size={iconSize} strokeWidth={2.1} />;
      case 'converter':
        return <Film size={iconSize} strokeWidth={2.1} />;
      case 'ruffle':
        return <Gamepad2 size={iconSize} strokeWidth={2.1} />;
      case 'sqlite':
        return <Database size={iconSize} strokeWidth={2.1} />;
      case 'cyberchef':
        return <ShieldCheck size={iconSize} strokeWidth={2.1} />;
    }
  };

  return (
    <span
      className="app-squircle mac-gloss-squircle"
      style={{
        width: size,
        height: size,
        background: gradientMap[appId] ?? def.accentBg,
        color: fgColor,
      }}
    >
      {renderGlyph()}
    </span>
  );
}

/** Authentic macOS frosted mesh Trash bin */
export function TrashDockIcon({ isEmpty, size = 48 }: { isEmpty: boolean; size?: number }) {
  const uid = useId();
  const bodyId = `mac-trash-body-${uid}`;
  return (
    <span className="mac-icon-wrap" style={{ width: size, height: size }}>
      <svg width={size} height={size} viewBox="0 0 64 64" fill="none" aria-hidden="true">
        <defs>
          <linearGradient id={bodyId} x1="14" y1="14" x2="50" y2="58" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#e2e8f0" stopOpacity="0.92" />
            <stop offset="50%" stopColor="#94a3b8" stopOpacity="0.88" />
            <stop offset="100%" stopColor="#64748b" stopOpacity="0.95" />
          </linearGradient>
        </defs>
        {!isEmpty && (
          <>
            <circle cx="26" cy="18" r="8" fill="#f8fafc" />
            <circle cx="37" cy="17" r="9" fill="#e2e8f0" />
            <circle cx="32" cy="14" r="7" fill="#ffffff" />
          </>
        )}
        <path
          d="M15 16H49L45.5 55C45.2 57.3 43.3 59 41 59H23C20.7 59 18.8 57.3 18.5 55L15 16Z"
          fill={`url(#${bodyId})`}
          stroke="rgba(255,255,255,0.45)"
          strokeWidth="1.2"
        />
        <ellipse cx="32" cy="16" rx="17" ry="4" fill="#cbd5e1" stroke="rgba(255,255,255,0.6)" strokeWidth="1" />
        <line x1="23" y1="24" x2="25" y2="53" stroke="rgba(15,23,42,0.25)" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="32" y1="24" x2="32" y2="53" stroke="rgba(15,23,42,0.25)" strokeWidth="2.2" strokeLinecap="round" />
        <line x1="41" y1="24" x2="39" y2="53" stroke="rgba(15,23,42,0.25)" strokeWidth="2.2" strokeLinecap="round" />
      </svg>
    </span>
  );
}

export function VfsNodeGlyph({ node, size = 40 }: { node: VfsNode; size?: number }) {
  if (node.type === 'folder') {
    return <DockFolderIcon size={size} />;
  }

  if (isEncryptedNode(node)) {
    return (
      <span
        className="app-squircle mac-gloss-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(145deg, #1e293b, #0f172a)',
          border: '1px solid rgba(251, 191, 36, 0.5)',
        }}
      >
        <Lock size={Math.round(size * 0.5)} color="#fbbf24" />
      </span>
    );
  }

  if (isFontNode(node)) {
    return (
      <span
        className="app-squircle mac-gloss-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(155deg, #6366f1 0%, #4338ca 100%)',
          border: '1px solid rgba(255, 255, 255, 0.22)',
        }}
      >
        <Type size={Math.round(size * 0.5)} color="#ffffff" />
      </span>
    );
  }

  if (isNotebookNode(node)) {
    return <AppSquircleIcon appId="python" size={size} />;
  }

  if (is3dModelNode(node)) {
    return <AppSquircleIcon appId="viewer3d" size={size} />;
  }

  if (isHwpNode(node)) {
    return <AppSquircleIcon appId="hwp" size={size} />;
  }

  if (isDocxNode(node)) {
    return <AppSquircleIcon appId="word" size={size} />;
  }
  if (isXlsxNode(node)) {
    return <AppSquircleIcon appId="excel" size={size} />;
  }
  if (isPptxNode(node)) {
    return <AppSquircleIcon appId="powerpoint" size={size} />;
  }
  if (isExcalidrawNode(node)) {
    return <AppSquircleIcon appId="excalidraw" size={size} />;
  }
  if (isBlockNoteNode(node)) {
    return <AppSquircleIcon appId="blocknote" size={size} />;
  }
  if (isSwfNode(node)) {
    return <AppSquircleIcon appId="ruffle" size={size} />;
  }
  if (isSqliteNode(node)) {
    return <AppSquircleIcon appId="sqlite" size={size} />;
  }

  if (isImageNode(node) && node.content) {
    return (
      <span
        className="app-squircle"
        style={{
          width: size,
          height: size,
          overflow: 'hidden',
          background: '#0f172a',
          border: '1.5px solid rgba(255,255,255,0.45)',
        }}
      >
        <img
          src={node.content}
          alt={node.name}
          draggable={false}
          style={{ width: '100%', height: '100%', objectFit: 'cover' }}
        />
      </span>
    );
  }

  if (isAudioOrVideoNode(node)) {
    return (
      <span
        className="app-squircle mac-gloss-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(155deg, #fb7185, #e11d48)',
        }}
      >
        <Music size={Math.round(size * 0.52)} />
      </span>
    );
  }

  const ext = getExtension(node.name);
  if (ext === 'zip') {
    return (
      <span
        className="app-squircle mac-gloss-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(155deg, #f59e0b, #b45309)',
        }}
      >
        <FileArchive size={Math.round(size * 0.52)} />
      </span>
    );
  }

  if (ext === 'csv' || ext === 'tsv') {
    return (
      <span
        className="app-squircle mac-gloss-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(155deg, #34d399, #059669)',
        }}
      >
        <FileSpreadsheet size={Math.round(size * 0.52)} />
      </span>
    );
  }

  if (ext === 'pdf') {
    return (
      <span
        className="app-squircle mac-gloss-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(155deg, #f43f5e, #be123c)',
        }}
      >
        <FileText size={Math.round(size * 0.52)} />
      </span>
    );
  }

  if (ext === 'json') {
    return (
      <span
        className="app-squircle mac-gloss-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(155deg, #fbbf24, #d97706)',
        }}
      >
        <FileJson size={Math.round(size * 0.52)} />
      </span>
    );
  }

  if (['js', 'ts', 'tsx', 'jsx', 'html', 'css'].includes(ext)) {
    return (
      <span
        className="app-squircle mac-gloss-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(155deg, #334155, #0f172a)',
        }}
      >
        <FileCode2 size={Math.round(size * 0.52)} color="#38bdf8" />
      </span>
    );
  }

  return (
    <span
      className="app-squircle"
      style={{
        width: size,
        height: size,
        background: 'linear-gradient(160deg, #ffffff, #e2e8f0)',
        color: '#334155',
      }}
    >
      <FileText size={Math.round(size * 0.52)} />
    </span>
  );
}
