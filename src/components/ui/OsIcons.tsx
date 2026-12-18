import {
  BookOpen,
  Calculator,
  Calendar,
  Code2,
  Database,
  FileArchive,
  FileCode2,
  FileJson,
  FileSpreadsheet,
  FileText,
  Film,
  Folder,
  Gamepad2,
  Image as ImageIcon,
  Kanban,
  Lock,
  Music,
  Paintbrush,
  PenTool,
  Settings,
  Shapes,
  ShieldCheck,
  StickyNote,
  Table2,
  Terminal,
  Trash2,
} from 'lucide-react';
import { APP_DEFINITIONS } from '../../os/registry/apps';
import type { AppId, VfsNode } from '../../os/types';
import {
  getExtension,
  isAudioOrVideoNode,
  isBlockNoteNode,
  isDocxNode,
  isEncryptedNode,
  isExcalidrawNode,
  isHwpNode,
  isImageNode,
  isPptxNode,
  isSqliteNode,
  isSwfNode,
  isXlsxNode,
} from '../../os/vfs/pathUtils';

export function AppSquircleIcon({ appId, size = 44 }: { appId: AppId; size?: number }) {
  const def = APP_DEFINITIONS[appId];
  const iconSize = Math.round(size * 0.52);

  const renderGlyph = () => {
    switch (appId) {
      case 'files':
        return <Folder size={iconSize} strokeWidth={2} />;
      case 'hwp':
        return (
          <span
            style={{
              fontWeight: 800,
              fontSize: Math.round(size * 0.5),
              lineHeight: 1,
              letterSpacing: '-0.04em',
              fontFamily: 'var(--font-sans)',
            }}
          >
            한
          </span>
        );
      case 'word':
      case 'excel':
      case 'powerpoint': {
        const letter = appId === 'word' ? 'W' : appId === 'excel' ? 'X' : 'P';
        return (
          <span
            style={{
              fontWeight: 800,
              fontSize: Math.round(size * 0.48),
              lineHeight: 1,
              letterSpacing: '-0.03em',
              fontFamily: 'var(--font-sans)',
            }}
          >
            {letter}
          </span>
        );
      }
      case 'editor':
        return <Code2 size={iconSize} strokeWidth={2} />;
      case 'terminal':
        return <Terminal size={iconSize} strokeWidth={2.2} />;
      case 'kanban':
        return <Kanban size={iconSize} strokeWidth={2} />;
      case 'blocknote':
        return <BookOpen size={iconSize} strokeWidth={2} />;
      case 'calendar':
        return <Calendar size={iconSize} strokeWidth={2} />;
      case 'viewer':
        return <Table2 size={iconSize} strokeWidth={2} />;
      case 'whiteboard':
        return <PenTool size={iconSize} strokeWidth={2} />;
      case 'excalidraw':
        return <Shapes size={iconSize} strokeWidth={2} />;
      case 'photostudio':
        return <Paintbrush size={iconSize} strokeWidth={2} />;
      case 'media':
        return <ImageIcon size={iconSize} strokeWidth={2} />;
      case 'converter':
        return <Film size={iconSize} strokeWidth={2} />;
      case 'ruffle':
        return <Gamepad2 size={iconSize} strokeWidth={2} />;
      case 'notes':
        return <StickyNote size={iconSize} strokeWidth={2} />;
      case 'calculator':
        return <Calculator size={iconSize} strokeWidth={2} />;
      case 'sqlite':
        return <Database size={iconSize} strokeWidth={2} />;
      case 'cyberchef':
        return <ShieldCheck size={iconSize} strokeWidth={2} />;
      case 'settings':
        return <Settings size={iconSize} strokeWidth={2} />;
    }
  };

  return (
    <span
      className="app-squircle"
      style={{
        width: size,
        height: size,
        background: def.accentBg,
        color: def.accentFg,
      }}
    >
      {renderGlyph()}
    </span>
  );
}

export function TrashDockIcon({ isEmpty, size = 44 }: { isEmpty: boolean; size?: number }) {
  const iconSize = Math.round(size * 0.5);
  return (
    <span
      className="app-squircle"
      style={{
        width: size,
        height: size,
        background: isEmpty
          ? 'linear-gradient(145deg, rgba(71,85,105,0.85), rgba(30,41,59,0.92))'
          : 'linear-gradient(145deg, #e11d48, #9f1239)',
      }}
    >
      <Trash2 size={iconSize} strokeWidth={2} />
    </span>
  );
}

export function VfsNodeGlyph({ node, size = 40 }: { node: VfsNode; size?: number }) {
  if (node.type === 'folder') {
    return (
      <span
        className="app-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(150deg, #38bdf8, #0284c7)',
        }}
      >
        <Folder size={Math.round(size * 0.54)} fill="rgba(255,255,255,0.25)" />
      </span>
    );
  }

  if (isEncryptedNode(node)) {
    return (
      <span
        className="app-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(145deg, #0f172a, #1e293b)',
          border: '1px solid rgba(251, 191, 36, 0.45)',
        }}
      >
        <Lock size={Math.round(size * 0.5)} color="#fbbf24" />
      </span>
    );
  }

  if (isHwpNode(node)) {
    return (
      <span
        className="app-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(145deg, #2563eb, #1e40af)',
          color: '#ffffff',
          fontWeight: 800,
          fontSize: Math.round(size * 0.48),
          lineHeight: 1,
        }}
      >
        한
      </span>
    );
  }

  if (isDocxNode(node) || isXlsxNode(node) || isPptxNode(node)) {
    const letter = isDocxNode(node) ? 'W' : isXlsxNode(node) ? 'X' : 'P';
    const bg = isDocxNode(node) ? '#1e40af' : isXlsxNode(node) ? '#166534' : '#9a3412';
    const fg = isDocxNode(node) ? '#dbeafe' : isXlsxNode(node) ? '#dcfce7' : '#ffedd5';
    return (
      <span
        className="app-squircle"
        style={{
          width: size,
          height: size,
          background: bg,
          color: fg,
          fontWeight: 800,
          fontSize: Math.round(size * 0.46),
          lineHeight: 1,
        }}
      >
        {letter}
      </span>
    );
  }

  if (isExcalidrawNode(node)) {
    return (
      <span className="app-squircle" style={{ width: size, height: size, background: '#312e81', color: '#c7d2fe' }}>
        <Shapes size={Math.round(size * 0.5)} />
      </span>
    );
  }

  if (isBlockNoteNode(node)) {
    return (
      <span className="app-squircle" style={{ width: size, height: size, background: '#1e293b', color: '#f8fafc' }}>
        <BookOpen size={Math.round(size * 0.5)} />
      </span>
    );
  }

  if (isSwfNode(node)) {
    return (
      <span className="app-squircle" style={{ width: size, height: size, background: '#78350f', color: '#fde68a' }}>
        <Gamepad2 size={Math.round(size * 0.5)} />
      </span>
    );
  }

  if (isSqliteNode(node)) {
    return (
      <span className="app-squircle" style={{ width: size, height: size, background: '#0f3d56', color: '#7dd3fc' }}>
        <Database size={Math.round(size * 0.5)} />
      </span>
    );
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
          border: '1px solid rgba(255,255,255,0.22)',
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
        className="app-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(145deg, #0d9488, #115e59)',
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
        className="app-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(145deg, #d97706, #92400e)',
        }}
      >
        <FileArchive size={Math.round(size * 0.52)} />
      </span>
    );
  }

  if (ext === 'csv' || ext === 'tsv') {
    return (
      <span
        className="app-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(145deg, #059669, #065f46)',
        }}
      >
        <FileSpreadsheet size={Math.round(size * 0.52)} />
      </span>
    );
  }

  if (ext === 'pdf') {
    return (
      <span
        className="app-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(145deg, #e11d48, #9f1239)',
        }}
      >
        <FileText size={Math.round(size * 0.52)} />
      </span>
    );
  }

  if (ext === 'json') {
    return (
      <span
        className="app-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(145deg, #f59e0b, #b45309)',
        }}
      >
        <FileJson size={Math.round(size * 0.52)} />
      </span>
    );
  }

  if (['js', 'ts', 'tsx', 'jsx', 'html', 'css'].includes(ext)) {
    return (
      <span
        className="app-squircle"
        style={{
          width: size,
          height: size,
          background: 'linear-gradient(145deg, #1e293b, #0f172a)',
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
        background: 'linear-gradient(150deg, #f8fafc, #cbd5e1)',
        color: '#1e293b',
      }}
    >
      <FileText size={Math.round(size * 0.52)} />
    </span>
  );
}
