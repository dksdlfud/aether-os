import React, { useEffect, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import type { WindowInstance } from '../../os/types';
import { formatBytes, normalizePath } from '../../os/vfs/pathUtils';

interface TermLine {
  id: string;
  kind: 'cmd' | 'out' | 'err' | 'accent';
  text: string;
}

export function TerminalApp({ win }: { win: WindowInstance }) {
  const username = useSystemStore((s) => s.username);

  const [cwd, setCwd] = useState<string>(
    win.payload?.initialDir ? normalizePath(win.payload.initialDir) : '/Desktop'
  );
  const [input, setInput] = useState('');
  const [cmdHistory, setCmdHistory] = useState<string[]>([]);
  const [, setHistCursor] = useState(-1);
  const [lines, setLines] = useState<TermLine[]>([
    {
      id: 'init-1',
      kind: 'accent',
      text: 'AetherShell v1.0.0 — IndexedDB 가상 파일 시스템 실시간 연동 터미널',
    },
    {
      id: 'init-2',
      kind: 'out',
      text: "도움말을 보려면 'help', 시스템 요약은 'neofetch'를 입력하세요.",
    },
  ]);

  const scrollRef = useRef<HTMLDivElement>(null);
  const inputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight });
  }, [lines]);

  const appendLines = (entries: Omit<TermLine, 'id'>[]) => {
    setLines((prev) => [
      ...prev,
      ...entries.map((e, i) => ({
        ...e,
        id: `ln-${Date.now()}-${i}-${Math.random().toString(36).slice(2, 5)}`,
      })),
    ]);
  };

  const resolveArgPath = (raw: string) => {
    if (raw === '~') return '/Desktop';
    if (raw.startsWith('~/')) return normalizePath('/Desktop/' + raw.slice(2));
    return normalizePath(raw, cwd);
  };

  const buildTreeString = (dirPath: string, prefix = ''): string[] => {
    const items = useVfsStore.getState().listChildren(dirPath);
    const out: string[] = [];
    items.forEach((item, idx) => {
      const isLast = idx === items.length - 1;
      const connector = isLast ? '└── ' : '├── ';
      out.push(`${prefix}${connector}${item.name}${item.type === 'folder' ? '/' : ''}`);
      if (item.type === 'folder') {
        const childPrefix = prefix + (isLast ? '    ' : '│   ');
        out.push(...buildTreeString(item.path, childPrefix));
      }
    });
    return out;
  };

  const executeCommand = async (rawLine: string) => {
    const vfs = useVfsStore.getState();
    const trimmed = rawLine.trim();
    appendLines([{ kind: 'cmd', text: `aether:${cwd}$ ${rawLine}` }]);
    if (!trimmed) return;

    setCmdHistory((prev) => [...prev, trimmed]);
    setHistCursor(-1);

    // Handle echo redirection: echo hello > file.txt  or  >>
    const redirectMatch = trimmed.match(/^echo\s+([\s\S]+?)\s*(>>|>)\s*(\S+)$/);
    if (redirectMatch) {
      const [, rawBody, op, targetArg] = redirectMatch;
      const cleanText = rawBody.replace(/^["']|["']$/g, '');
      const destPath = resolveArgPath(targetArg);
      const existing = vfs.getNode(destPath);
      if (existing && existing.type === 'folder') {
        appendLines([{ kind: 'err', text: `오류: '${destPath}'는 디렉터리입니다.` }]);
        return;
      }
      const nextContent =
        op === '>>' && existing?.content
          ? `${existing.content}\n${cleanText}`
          : cleanText;
      await vfs.writeFile(destPath, nextContent);
      appendLines([{ kind: 'out', text: `'${destPath}' 파일에 기록했습니다.` }]);
      return;
    }

    const tokens = trimmed.match(/(?:[^\s"']+|"[^"]*"|'[^']*')+/g)?.map((t) =>
      t.replace(/^["']|["']$/g, '')
    ) ?? [];
    const cmd = tokens[0]?.toLowerCase();
    const args = tokens.slice(1);

    switch (cmd) {
      case 'help':
        appendLines([
          {
            kind: 'out',
            text: [
              '사용 가능한 명령어:',
              '  ls [-l] [경로]         디렉터리 목록 보기',
              '  cd <경로>              작업 디렉터리 이동 (~ 는 /Desktop)',
              '  pwd                    현재 디렉터리 경로 출력',
              '  tree [경로]            폴더 트리 구조 시각화',
              '  cat <파일>             텍스트 파일 내용 출력',
              '  touch <파일>           새 빈 파일 생성 (바탕화면 즉시 반영)',
              '  mkdir <폴더>           새 디렉터리 생성',
              '  echo "내용" > <파일>   파일에 문자열 저장 (>> 이어쓰기)',
              '  cp <원본> <대상폴더>   파일/폴더 복사',
              '  mv <원본> <대상폴더>   파일/폴더 이동',
              '  rm <경로>              휴지통으로 이동',
              '  find <검색어>          전체 VFS 파일 이름 검색',
              '  zip <경로>             파일/폴더를 .zip으로 압축',
              '  open <경로>            연결된 GUI 앱(CodePad, 미디어 등)으로 열기',
              '  calc <수식>            수식 계산 (예: calc 1024 * 64)',
              '  df / neofetch / clear  저장소 정보, 시스템 요약, 화면 지우기',
            ].join('\n'),
          },
        ]);
        break;

      case 'clear':
        setLines([]);
        break;

      case 'pwd':
        appendLines([{ kind: 'out', text: cwd }]);
        break;

      case 'whoami':
        appendLines([{ kind: 'out', text: username }]);
        break;

      case 'date':
        appendLines([{ kind: 'out', text: new Date().toLocaleString('ko-KR') }]);
        break;

      case 'df': {
        const total = Object.keys(vfs.nodes).length;
        const used = formatBytes(vfs.getTotalUsedBytes());
        appendLines([
          {
            kind: 'out',
            text: `Filesystem          Nodes    Used      Mounted on\nIndexedDB-VFS       ${String(total).padEnd(8)} ${used.padEnd(9)} /`,
          },
        ]);
        break;
      }

      case 'neofetch': {
        const nodeCount = Object.keys(vfs.nodes).length;
        const used = formatBytes(vfs.getTotalUsedBytes());
        appendLines([
          {
            kind: 'accent',
            text: [
              '      ╱╲        ' + `${username}@aether-os`,
              '     ╱  ╲       ──────────────────────────',
              '    ╱ /\\ ╲      OS: AetherOS Web Desktop 1.0',
              '   ╱ /──\\ ╲     Kernel: Zero-Backend Client Engine',
              '  ╱ /    \\ ╲    Shell: AetherShell 1.0',
              ` ╱_╱      \\_╲   VFS: IndexedDB (${nodeCount} nodes, ${used})`,
              `                Viewport: ${window.innerWidth}x${window.innerHeight}`,
            ].join('\n'),
          },
        ]);
        break;
      }

      case 'ls': {
        const isLong = args.includes('-l');
        const pathArg = args.find((a) => !a.startsWith('-'));
        const target = pathArg ? resolveArgPath(pathArg) : cwd;
        const node = vfs.getNode(target);
        if (!node) {
          appendLines([{ kind: 'err', text: `ls: '${target}': 해당 파일이나 디렉터리가 없습니다.` }]);
          break;
        }
        if (node.type === 'file') {
          appendLines([{ kind: 'out', text: node.name }]);
          break;
        }
        const items = vfs.listChildren(target);
        if (items.length === 0) {
          appendLines([{ kind: 'out', text: '(비어 있음)' }]);
          break;
        }
        if (isLong) {
          const formatted = items
            .map((i) => {
              const kindFlag = i.type === 'folder' ? 'drwxr-xr-x' : '-rw-r--r--';
              const sz = (i.type === 'folder' ? '-' : formatBytes(i.size)).padStart(8);
              return `${kindFlag}  ${sz}  ${i.name}${i.type === 'folder' ? '/' : ''}`;
            })
            .join('\n');
          appendLines([{ kind: 'out', text: formatted }]);
        } else {
          appendLines([
            {
              kind: 'out',
              text: items
                .map((i) => (i.type === 'folder' ? `[${i.name}/]` : i.name))
                .join('   '),
            },
          ]);
        }
        break;
      }

      case 'cd': {
        const target = args[0] ? resolveArgPath(args[0]) : '/Desktop';
        const node = vfs.getNode(target);
        if (!node) {
          appendLines([{ kind: 'err', text: `cd: '${target}': 디렉터리를 찾을 수 없습니다.` }]);
        } else if (node.type !== 'folder') {
          appendLines([{ kind: 'err', text: `cd: '${target}': 디렉터리가 아닙니다.` }]);
        } else {
          setCwd(node.path);
        }
        break;
      }

      case 'tree': {
        const target = args[0] ? resolveArgPath(args[0]) : cwd;
        const node = vfs.getNode(target);
        if (!node || node.type !== 'folder') {
          appendLines([{ kind: 'err', text: `tree: '${target}': 유효한 폴더가 아닙니다.` }]);
          break;
        }
        const treeLines = [target, ...buildTreeString(target)];
        appendLines([{ kind: 'out', text: treeLines.join('\n') }]);
        break;
      }

      case 'cat': {
        if (!args[0]) {
          appendLines([{ kind: 'err', text: '사용법: cat <파일경로>' }]);
          break;
        }
        const target = resolveArgPath(args[0]);
        const node = vfs.getNode(target);
        if (!node) {
          appendLines([{ kind: 'err', text: `cat: '${target}': 파일이 없습니다.` }]);
        } else if (node.type === 'folder') {
          appendLines([{ kind: 'err', text: `cat: '${target}': 디렉터리입니다.` }]);
        } else if (node.content?.startsWith('data:')) {
          appendLines([{ kind: 'out', text: `[바이너리 데이터: ${node.mimeType}, ${formatBytes(node.size)}]` }]);
        } else {
          appendLines([{ kind: 'out', text: node.content ?? '' }]);
        }
        break;
      }

      case 'touch': {
        if (!args[0]) {
          appendLines([{ kind: 'err', text: '사용법: touch <파일명>' }]);
          break;
        }
        const target = resolveArgPath(args[0]);
        if (!vfs.exists(target)) {
          await vfs.writeFile(target, '');
        }
        appendLines([{ kind: 'out', text: `생성됨: ${target}` }]);
        break;
      }

      case 'mkdir': {
        if (!args[0]) {
          appendLines([{ kind: 'err', text: '사용법: mkdir <폴더명>' }]);
          break;
        }
        const target = resolveArgPath(args[0]);
        if (vfs.exists(target)) {
          appendLines([{ kind: 'err', text: `mkdir: '${target}': 이미 존재합니다.` }]);
          break;
        }
        const idx = target.lastIndexOf('/');
        const parent = idx <= 0 ? '/' : target.slice(0, idx);
        const name = target.slice(idx + 1);
        const created = await vfs.createFolder(parent, name);
        appendLines([{ kind: 'out', text: `디렉터리 생성됨: ${created.path}` }]);
        break;
      }

      case 'rm': {
        const targetArg = args.find((a) => !a.startsWith('-'));
        if (!targetArg) {
          appendLines([{ kind: 'err', text: '사용법: rm <경로>' }]);
          break;
        }
        const target = resolveArgPath(targetArg);
        if (!vfs.exists(target)) {
          appendLines([{ kind: 'err', text: `rm: '${target}': 대상이 존재하지 않습니다.` }]);
          break;
        }
        await vfs.trashNode(target);
        appendLines([{ kind: 'out', text: `'${target}' 항목을 휴지통으로 이동했습니다.` }]);
        break;
      }

      case 'cp': {
        if (args.length < 2) {
          appendLines([{ kind: 'err', text: '사용법: cp <원본> <대상폴더>' }]);
          break;
        }
        const src = resolveArgPath(args[0]);
        const dest = resolveArgPath(args[1]);
        const copied = await vfs.copyNode(src, dest);
        if (copied) {
          appendLines([{ kind: 'out', text: `복사됨 -> ${copied.path}` }]);
        } else {
          appendLines([{ kind: 'err', text: '복사에 실패했습니다. 경로를 확인하세요.' }]);
        }
        break;
      }

      case 'mv': {
        if (args.length < 2) {
          appendLines([{ kind: 'err', text: '사용법: mv <원본> <대상폴더>' }]);
          break;
        }
        const src = resolveArgPath(args[0]);
        const dest = resolveArgPath(args[1]);
        const destNode = vfs.getNode(dest);
        if (destNode && destNode.type === 'folder') {
          const moved = await vfs.moveNode(src, dest);
          appendLines([
            moved
              ? { kind: 'out', text: `이동됨 -> ${moved.path}` }
              : { kind: 'err', text: '이동 실패' },
          ]);
        } else {
          const newName = dest.split('/').pop() ?? args[1];
          const renamed = await vfs.renameNode(src, newName);
          appendLines([
            renamed
              ? { kind: 'out', text: `이름 변경됨 -> ${renamed.path}` }
              : { kind: 'err', text: '이름 변경 실패' },
          ]);
        }
        break;
      }

      case 'find': {
        if (!args[0]) {
          appendLines([{ kind: 'err', text: '사용법: find <검색어>' }]);
          break;
        }
        const matches = vfs.searchNodes(args[0]);
        appendLines([
          {
            kind: 'out',
            text: matches.length
              ? matches.map((m) => m.path).join('\n')
              : '일치하는 항목이 없습니다.',
          },
        ]);
        break;
      }

      case 'zip': {
        if (!args[0]) {
          appendLines([{ kind: 'err', text: '사용법: zip <경로>' }]);
          break;
        }
        const target = resolveArgPath(args[0]);
        const zipped = await vfs.compressPathToZip(target);
        appendLines([
          zipped
            ? { kind: 'out', text: `압축 완료: ${zipped.path}` }
            : { kind: 'err', text: '압축 대상을 찾을 수 없습니다.' },
        ]);
        break;
      }

      case 'open': {
        if (!args[0]) {
          appendLines([{ kind: 'err', text: '사용법: open <파일 또는 폴더>' }]);
          break;
        }
        const target = resolveArgPath(args[0]);
        const node = vfs.getNode(target);
        if (!node) {
          appendLines([{ kind: 'err', text: `open: '${target}': 대상이 없습니다.` }]);
        } else {
          vfs.openNode(node);
          appendLines([{ kind: 'out', text: `'${node.name}' 실행 중...` }]);
        }
        break;
      }

      case 'calc': {
        const expr = args.join(' ');
        if (!expr || !/^[0-9+\-*/().%\s]+$/.test(expr)) {
          appendLines([{ kind: 'err', text: '사용법: calc <수식> (예: calc (120 + 80) * 3)' }]);
          break;
        }
        try {
          const val = new Function(`return (${expr})`)();
          appendLines([{ kind: 'accent', text: `= ${val}` }]);
        } catch {
          appendLines([{ kind: 'err', text: '수식 계산 오류' }]);
        }
        break;
      }

      case 'echo':
        appendLines([{ kind: 'out', text: args.join(' ') }]);
        break;

      default:
        appendLines([
          {
            kind: 'err',
            text: `aethershell: '${cmd}' 명령어를 찾을 수 없습니다. ('help' 입력)`,
          },
        ]);
    }
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter') {
      const current = input;
      setInput('');
      void executeCommand(current);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (cmdHistory.length === 0) return;
      setHistCursor((prev) => {
        const nextIdx = prev < 0 ? cmdHistory.length - 1 : Math.max(0, prev - 1);
        setInput(cmdHistory[nextIdx]);
        return nextIdx;
      });
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setHistCursor((prev) => {
        if (prev < 0) return -1;
        const nextIdx = prev + 1;
        if (nextIdx >= cmdHistory.length) {
          setInput('');
          return -1;
        }
        setInput(cmdHistory[nextIdx]);
        return nextIdx;
      });
    } else if (e.key === 'Tab') {
      e.preventDefault();
      const parts = input.split(/\s+/);
      const lastToken = parts[parts.length - 1] ?? '';
      if (!lastToken) return;
      const candidates = useVfsStore
        .getState()
        .listChildren(cwd)
        .filter((n) => n.name.toLowerCase().startsWith(lastToken.toLowerCase()));
      if (candidates.length === 1) {
        parts[parts.length - 1] = candidates[0].name.includes(' ')
          ? `"${candidates[0].name}"`
          : candidates[0].name;
        setInput(parts.join(' '));
      }
    }
  };

  return (
    <div
      ref={scrollRef}
      onClick={() => inputRef.current?.focus()}
      style={{
        flex: 1,
        background: 'rgba(9, 13, 20, 0.94)',
        color: '#e2e8f0',
        fontFamily: 'var(--font-mono)',
        fontSize: 12.8,
        lineHeight: 1.58,
        padding: '14px 16px',
        overflowY: 'auto',
        cursor: 'text',
      }}
    >
      {lines.map((ln) => (
        <div
          key={ln.id}
          style={{
            whiteSpace: 'pre-wrap',
            wordBreak: 'break-word',
            marginBottom: 4,
            color:
              ln.kind === 'cmd'
                ? '#94a3b8'
                : ln.kind === 'err'
                  ? '#fb7185'
                  : ln.kind === 'accent'
                    ? '#38bdf8'
                    : '#e2e8f0',
          }}
        >
          {ln.text}
        </div>
      ))}

      <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginTop: 4 }}>
        <span style={{ color: '#34d399', fontWeight: 600, whiteSpace: 'nowrap' }}>
          aether:{cwd}$
        </span>
        <input
          ref={inputRef}
          autoFocus
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onKeyDown={handleKeyDown}
          spellCheck={false}
          autoComplete="off"
          style={{
            flex: 1,
            border: 'none',
            background: 'transparent',
            color: '#f8fafc',
            fontFamily: 'var(--font-mono)',
            fontSize: 12.8,
            outline: 'none',
          }}
        />
      </div>
    </div>
  );
}
