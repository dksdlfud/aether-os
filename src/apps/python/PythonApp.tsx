import {
  ArrowDown,
  ArrowUp,
  CheckCircle2,
  Code2,
  Download,
  FilePlus2,
  FolderOpen,
  ImageDown,
  Loader2,
  Package,
  Play,
  PlayCircle,
  RotateCcw,
  Save,
  SaveAll,
  Trash2,
  Type,
  X,
} from 'lucide-react';
import { marked } from 'marked';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { WindowInstance } from '../../os/types';
import { sanitizeMarkdownHtml } from '../../os/utils/sanitizeHtml';
import {
  formatBytes,
  getBaseName,
  getExtension,
  isEncryptedNode,
  joinPath,
} from '../../os/vfs/pathUtils';
import {
  type CellExecutionResult,
  getInstalledPythonPackages,
  installPythonPackage,
  PYODIDE_VERSION,
  restartPythonKernel,
  runPythonCell,
} from './pyodideRuntime';

interface NotebookCell {
  id: string;
  type: 'code' | 'markdown';
  source: string;
  execCount: number | null;
  running?: boolean;
  output?: CellExecutionResult | null;
  editingMd?: boolean;
}

const IPYNB_MIME = 'application/x-ipynb+json';

const QUICK_PACKAGES = ['numpy', 'matplotlib', 'pandas', 'scipy', 'sympy'];

const STARTER_CELLS: NotebookCell[] = [
  {
    id: 'c-intro',
    type: 'markdown',
    source:
      '# AetherOS Python 노트북\n브라우저 WASM(`Pyodide`) 환경에서 서버 없이 Python 3.12, NumPy, Matplotlib, SymPy를 실행합니다. **Shift + Enter**로 셀을 실행해 보세요.',
    execCount: null,
    editingMd: false,
  },
  {
    id: 'c-hello',
    type: 'code',
    source: `import sys, math
print("Python:", sys.version.split()[0])
primes = [n for n in range(2, 50) if all(n % d != 0 for d in range(2, int(math.sqrt(n)) + 1))]
print("50 이하 소수:", primes)
sum(primes)`,
    execCount: null,
    output: null,
  },
];

const TEMPLATES: { id: string; label: string; cells: Omit<NotebookCell, 'id' | 'execCount' | 'output'>[] }[] = [
  {
    id: 'matplotlib',
    label: 'NumPy + Matplotlib 그래프',
    cells: [
      {
        type: 'markdown',
        source: '## 감쇠 진동 그래프 (NumPy + Matplotlib)\n`plt.plot(...)`을 실행하면 고해상도 PNG 차트가 셀 아래에 자동 렌더링됩니다.',
        editingMd: false,
      },
      {
        type: 'code',
        source: `import numpy as np
import matplotlib.pyplot as plt

x = np.linspace(0, 4 * np.pi, 400)
y1 = np.exp(-0.18 * x) * np.sin(3 * x)
y2 = np.exp(-0.18 * x)

plt.figure(figsize=(6.4, 3.4))
plt.plot(x, y1, color="#0a84ff", lw=2, label="Damped Wave")
plt.plot(x, y2, "--", color="#ff9f0a", lw=1.4, label="Envelope")
plt.plot(x, -y2, "--", color="#ff9f0a", lw=1.4)
plt.title("Damped Harmonic Oscillation")
plt.grid(alpha=0.25)
plt.legend()
plt.tight_layout()`,
      },
    ],
  },
  {
    id: 'sympy',
    label: 'SymPy 기호 미적분',
    cells: [
      {
        type: 'markdown',
        source: '## SymPy 기호 수학\n도함수, 부정적분, 방정식 해를 기호로 계산합니다.',
        editingMd: false,
      },
      {
        type: 'code',
        source: `import sympy as sp

x = sp.Symbol('x')
f = x**3 - 3*x**2 + 2
print("f(x)    =", f)
print("f'(x)   =", sp.diff(f, x))
print("∫f(x)dx =", sp.integrate(f, x))
print("Roots   =", sp.solve(f, x))`,
      },
    ],
  },
  {
    id: 'vfs',
    label: 'VFS 파일 읽기 (/aether)',
    cells: [
      {
        type: 'markdown',
        source: '## AetherOS 가상 파일 시스템 연동\n`/aether/Documents`, `/aether/Desktop` 등 VFS 파일이 자동으로 마운트됩니다.',
        editingMd: false,
      },
      {
        type: 'code',
        source: `import os

for folder in ['/aether/Desktop', '/aether/Documents', '/aether/Downloads']:
    items = os.listdir(folder) if os.path.exists(folder) else []
    print(f"{folder}: {items}")`,
      },
    ],
  },
];

function makeCellId(): string {
  return `cell-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
}

function serializeIpynb(cells: NotebookCell[]): string {
  const nb = {
    nbformat: 4,
    nbformat_minor: 5,
    metadata: {
      kernelspec: {
        display_name: 'Python 3 (Pyodide)',
        language: 'python',
        name: 'python3',
      },
      language_info: {
        name: 'python',
        version: '3.12',
      },
    },
    cells: cells.map((c) => {
      const sourceLines = c.source.split('\n').map((line, idx, arr) =>
        idx < arr.length - 1 ? `${line}\n` : line
      );
      if (c.type === 'markdown') {
        return {
          cell_type: 'markdown',
          metadata: {},
          source: sourceLines,
        };
      }
      const outputs: unknown[] = [];
      if (c.output?.stdout) {
        outputs.push({ output_type: 'stream', name: 'stdout', text: [c.output.stdout] });
      }
      if (c.output?.resultText) {
        outputs.push({
          output_type: 'execute_result',
          execution_count: c.execCount,
          data: { 'text/plain': [c.output.resultText] },
          metadata: {},
        });
      }
      if (c.output?.images) {
        for (const img of c.output.images) {
          const b64 = img.includes(',') ? img.slice(img.indexOf(',') + 1) : img;
          outputs.push({
            output_type: 'display_data',
            data: { 'image/png': b64 },
            metadata: {},
          });
        }
      }
      return {
        cell_type: 'code',
        execution_count: c.execCount,
        metadata: {},
        source: sourceLines,
        outputs,
      };
    }),
  };
  return JSON.stringify(nb, null, 2);
}

function parseIpynb(raw: string): NotebookCell[] {
  const parsed = JSON.parse(raw) as {
    cells?: Array<{
      cell_type?: string;
      source?: string | string[];
      execution_count?: number | null;
    }>;
  };
  if (!parsed || !Array.isArray(parsed.cells) || parsed.cells.length === 0) {
    throw new Error('유효한 Jupyter 노트북(.ipynb) 형식이 아닙니다.');
  }
  return parsed.cells.map((c) => {
    const src = Array.isArray(c.source) ? c.source.join('') : String(c.source ?? '');
    const isMd = c.cell_type === 'markdown';
    return {
      id: makeCellId(),
      type: isMd ? 'markdown' : 'code',
      source: src,
      execCount: isMd ? null : c.execution_count ?? null,
      output: null,
      editingMd: false,
    };
  });
}

export default function PythonApp({ win }: { win: WindowInstance }) {
  const notify = useSystemStore((s) => s.notify);
  const nodes = useVfsStore((s) => s.nodes);
  const getNode = useVfsStore((s) => s.getNode);
  const writeFile = useVfsStore((s) => s.writeFile);
  const getUniquePath = useVfsStore((s) => s.getUniquePath);
  const updateWindowTitle = useWindowStore((s) => s.updateWindowTitle);

  const [cells, setCells] = useState<NotebookCell[]>(STARTER_CELLS);
  const [execCounter, setExecCounter] = useState(0);
  const [kernelState, setKernelState] = useState<'idle' | 'loading' | 'running' | 'ready' | 'error'>('idle');
  const [statusLabel, setStatusLabel] = useState('대기 중 (첫 실행 시 Python 로드)');
  const [showSidebar, setShowSidebar] = useState(true);
  const [currentPath, setCurrentPath] = useState<string | null>(null);
  const [fileName, setFileName] = useState('새 노트북.ipynb');
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsDir, setSaveAsDir] = useState<'/Documents' | '/Desktop'>('/Documents');
  const [saveAsName, setSaveAsName] = useState('새 노트북');
  const [pkgDraft, setPkgDraft] = useState('');
  const [installingPkg, setInstallingPkg] = useState<string | null>(null);
  const [installedPkgs, setInstalledPkgs] = useState<string[]>(() => getInstalledPythonPackages());

  const loadedPathRef = useRef<string | null | undefined>(undefined);
  const execCounterRef = useRef(0);

  const notebookFiles = useMemo(
    () =>
      Object.values(nodes)
        .filter(
          (n) =>
            n.type === 'file' &&
            !n.path.startsWith('/Trash/') &&
            !isEncryptedNode(n) &&
            ['ipynb', 'py'].includes(getExtension(n.name))
        )
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [nodes]
  );

  const loadFromVfs = useCallback(
    (path: string) => {
      const node = getNode(path);
      if (!node || node.type !== 'file') return;
      try {
        const ext = getExtension(node.name);
        if (ext === 'py') {
          setCells([
            {
              id: makeCellId(),
              type: 'code',
              source: node.content ?? '',
              execCount: null,
              output: null,
            },
          ]);
        } else {
          setCells(parseIpynb(node.content ?? ''));
        }
        setCurrentPath(node.path);
        setFileName(node.name);
        setSaveAsName(node.name.replace(/\.(ipynb|py)$/i, '') || '새 노트북');
        setSaveAsOpen(false);
        updateWindowTitle(win.id, `Python 노트북 — ${node.name}`);
      } catch (err) {
        notify('열기 실패', err instanceof Error ? err.message : '파일을 열 수 없습니다.', 'warning');
      }
    },
    [getNode, notify, updateWindowTitle, win.id]
  );

  useEffect(() => {
    const reqPath = win.payload?.filePath ?? null;
    if (loadedPathRef.current === reqPath) return;
    loadedPathRef.current = reqPath;
    if (reqPath) {
      loadFromVfs(reqPath);
    } else {
      updateWindowTitle(win.id, `Python 노트북 — ${fileName}`);
    }
  }, [fileName, loadFromVfs, updateWindowTitle, win.id, win.payload?.filePath]);

  const executeCell = useCallback(
    async (cellId: string) => {
      const target = cells.find((c) => c.id === cellId);
      if (!target || target.type !== 'code') return;

      setCells((prev) =>
        prev.map((c) => (c.id === cellId ? { ...c, running: true } : c))
      );
      setKernelState((prev) => (prev === 'idle' ? 'loading' : 'running'));

      try {
        const latestNodes = useVfsStore.getState().nodes;
        const result = await runPythonCell(target.source, latestNodes, (msg) => {
          setStatusLabel(msg);
        });
        execCounterRef.current += 1;
        const count = execCounterRef.current;
        setExecCounter(count);
        setCells((prev) =>
          prev.map((c) =>
            c.id === cellId ? { ...c, running: false, execCount: count, output: result } : c
          )
        );
        setKernelState('ready');
        setStatusLabel(`Python 3.12 준비됨 (Pyodide ${PYODIDE_VERSION})`);
      } catch (err) {
        const message = err instanceof Error ? err.message : String(err);
        setCells((prev) =>
          prev.map((c) =>
            c.id === cellId
              ? {
                  ...c,
                  running: false,
                  output: {
                    stdout: '',
                    stderr: '',
                    resultText: null,
                    images: [],
                    error: message,
                    durationMs: 0,
                  },
                }
              : c
          )
        );
        setKernelState('error');
        setStatusLabel('커널 오류');
        notify('Python 실행 오류', message, 'warning');
      }
    },
    [cells, notify]
  );

  const runAllCells = async () => {
    for (const c of cells) {
      if (c.type === 'code') {
        await executeCell(c.id);
      }
    }
  };

  const handleRestartKernel = async () => {
    await restartPythonKernel();
    execCounterRef.current = 0;
    setExecCounter(0);
    setCells((prev) => prev.map((c) => ({ ...c, execCount: null, output: null })));
    setKernelState('ready');
    setStatusLabel('커널 재시작 완료');
    notify('커널 재시작', 'Python 변수 상태와 출력이 초기화되었습니다.', 'info');
  };

  const handleInstallPkg = async (name: string) => {
    const clean = name.trim();
    if (!clean || installingPkg) return;
    setInstallingPkg(clean);
    setKernelState('loading');
    try {
      await installPythonPackage(clean, (msg) => setStatusLabel(msg));
      setInstalledPkgs(getInstalledPythonPackages());
      setPkgDraft('');
      setKernelState('ready');
      setStatusLabel(`'${clean}' 설치 완료`);
      notify('패키지 설치 완료', `Python 패키지 '${clean}'을(를) 사용할 수 있습니다.`, 'success');
    } catch (err) {
      setKernelState('ready');
      notify(
        '패키지 설치 실패',
        err instanceof Error ? err.message : `'${clean}' 설치 중 오류가 발생했습니다.`,
        'warning'
      );
    } finally {
      setInstallingPkg(null);
    }
  };

  const saveNotebookToPath = async (targetPath: string) => {
    const isPy = targetPath.toLowerCase().endsWith('.py');
    const content = isPy
      ? cells
          .filter((c) => c.type === 'code')
          .map((c) => c.source)
          .join('\n\n# %%\n')
      : serializeIpynb(cells);
    await writeFile(targetPath, content, isPy ? 'text/x-python' : IPYNB_MIME);
    const savedName = getBaseName(targetPath);
    setCurrentPath(targetPath);
    setFileName(savedName);
    setLastSavedAt(Date.now());
    setSaveAsOpen(false);
    updateWindowTitle(win.id, `Python 노트북 — ${savedName}`);
    notify('저장 완료', `'${targetPath}'에 저장했습니다.`, 'success');
  };

  const handleQuickSave = () => {
    if (currentPath) {
      void saveNotebookToPath(currentPath);
    } else {
      setSaveAsOpen(true);
    }
  };

  const handleSaveChartPng = async (dataUrl: string) => {
    const path = getUniquePath('/Pictures', `python-chart-${Date.now().toString().slice(-5)}.png`);
    await writeFile(path, dataUrl, 'image/png');
    notify('차트 저장됨', `'${path}'에 PNG 이미지로 저장했습니다.`, 'success');
  };

  const addCell = (type: 'code' | 'markdown', afterId?: string) => {
    const nextCell: NotebookCell = {
      id: makeCellId(),
      type,
      source: type === 'code' ? '' : '### 메모',
      execCount: null,
      output: null,
      editingMd: type === 'markdown',
    };
    setCells((prev) => {
      if (!afterId) return [...prev, nextCell];
      const idx = prev.findIndex((c) => c.id === afterId);
      if (idx < 0) return [...prev, nextCell];
      const copy = [...prev];
      copy.splice(idx + 1, 0, nextCell);
      return copy;
    });
  };

  const moveCell = (id: string, dir: -1 | 1) => {
    setCells((prev) => {
      const idx = prev.findIndex((c) => c.id === id);
      const nextIdx = idx + dir;
      if (idx < 0 || nextIdx < 0 || nextIdx >= prev.length) return prev;
      const copy = [...prev];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return copy;
    });
  };

  const deleteCell = (id: string) => {
    setCells((prev) => (prev.length > 1 ? prev.filter((c) => c.id !== id) : prev));
  };

  const applyTemplate = (tplId: string) => {
    const tpl = TEMPLATES.find((t) => t.id === tplId);
    if (!tpl) return;
    setCells(
      tpl.cells.map((c) => ({
        ...c,
        id: makeCellId(),
        execCount: null,
        output: null,
      }))
    );
    setCurrentPath(null);
    setFileName(`${tpl.label}.ipynb`);
    setSaveAsName(tpl.label);
    notify('템플릿 불러옴', `'${tpl.label}' 예제를 노트북에 로드했습니다.`, 'info');
  };

  const exportPyScript = () => {
    const script = cells
      .filter((c) => c.type === 'code')
      .map((c, idx) => `# %% Cell ${idx + 1}\n${c.source}`)
      .join('\n\n');
    const blob = new Blob([script], { type: 'text/x-python' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${saveAsName || 'notebook'}.py`;
    a.click();
    URL.revokeObjectURL(url);
  };

  void execCounter;

  return (
    <div className="py-nb-shell">
      {/* Top macOS Toolbar */}
      <div className="app-toolbar" style={{ gap: 6, flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`os-btn ${showSidebar ? 'os-btn-primary' : ''}`}
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setShowSidebar((v) => !v)}
        >
          <FolderOpen size={13} />
          <span>탐색</span>
        </button>
        <button
          type="button"
          id="py-btn-run-all"
          className="os-btn os-btn-primary"
          style={{ height: 26, fontSize: 11.5 }}
          disabled={kernelState === 'loading' || kernelState === 'running'}
          onClick={() => void runAllCells()}
        >
          <PlayCircle size={13} />
          <span>모두 실행</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => addCell('code')}
        >
          <Code2 size={13} />
          <span>+ 코드</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => addCell('markdown')}
        >
          <Type size={13} />
          <span>+ 마크다운</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => void handleRestartKernel()}
          title="커널 재시작"
        >
          <RotateCcw size={13} />
          <span>재시작</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={handleQuickSave}
        >
          <Save size={13} />
          <span>저장</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setSaveAsOpen((v) => !v)}
        >
          <SaveAll size={13} />
          <span>다른 이름</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          onClick={exportPyScript}
          title=".py 스크립트로 다운로드"
        >
          <Download size={13} />
          <span>.py</span>
        </button>

        <div style={{ flex: 1 }} />

        {/* Live Kernel Status Badge */}
        <div className={`py-kernel-badge is-${kernelState}`} id="py-kernel-status">
          {(kernelState === 'loading' || kernelState === 'running') && (
            <Loader2 size={11.5} className="spin" />
          )}
          {kernelState === 'ready' && <CheckCircle2 size={11.5} />}
          <span>{statusLabel}</span>
        </div>
      </div>

      {/* Inline Save As Bar */}
      {saveAsOpen && (
        <form
          onSubmit={(e) => {
            e.preventDefault();
            const clean = saveAsName.trim().replace(/\.(ipynb|py)$/i, '') || '새 노트북';
            const path = joinPath(saveAsDir, `${clean}.ipynb`);
            void saveNotebookToPath(path);
          }}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '7px 12px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--surface-toolbar)',
          }}
        >
          <span style={{ fontSize: 11.5, fontWeight: 600 }}>VFS 저장:</span>
          <select
            className="os-input"
            style={{ height: 26, fontSize: 11.5 }}
            value={saveAsDir}
            onChange={(e) => setSaveAsDir(e.target.value as '/Documents' | '/Desktop')}
          >
            <option value="/Documents">/Documents</option>
            <option value="/Desktop">/Desktop</option>
          </select>
          <input
            className="os-input"
            style={{ height: 26, fontSize: 11.5, flex: 1, minWidth: 140 }}
            value={saveAsName}
            onChange={(e) => setSaveAsName(e.target.value)}
            autoFocus
          />
          <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>.ipynb</span>
          <button type="submit" className="os-btn os-btn-primary" style={{ height: 26, fontSize: 11.5 }}>
            저장
          </button>
          <button
            type="button"
            className="os-btn"
            style={{ height: 26, padding: '0 6px' }}
            onClick={() => setSaveAsOpen(false)}
          >
            <X size={13} />
          </button>
        </form>
      )}

      {/* Main Split: Sidebar + Notebook Cells */}
      <div className="py-nb-body">
        {showSidebar && (
          <aside className="py-nb-sidebar">
            <div className="py-side-section">
              <div className="py-side-title">
                <span>내 노트북 ({notebookFiles.length})</span>
                <button
                  type="button"
                  className="sci-link-btn"
                  onClick={() => {
                    setCells(STARTER_CELLS.map((c) => ({ ...c, id: makeCellId() })));
                    setCurrentPath(null);
                    setFileName('새 노트북.ipynb');
                    setSaveAsName('새 노트북');
                  }}
                >
                  <FilePlus2 size={12} />
                </button>
              </div>
              {notebookFiles.length === 0 ? (
                <div className="py-side-empty">저장된 .ipynb / .py 파일이 없습니다.</div>
              ) : (
                notebookFiles.map((n) => (
                  <button
                    key={n.path}
                    type="button"
                    className={`py-side-item ${n.path === currentPath ? 'is-active' : ''}`}
                    onClick={() => loadFromVfs(n.path)}
                  >
                    <span className="py-side-name">{n.name}</span>
                    <span className="py-side-meta">
                      {n.parentPath} · {formatBytes(n.size)}
                    </span>
                  </button>
                ))
              )}
            </div>

            <div className="py-side-section">
              <div className="py-side-title">예제 템플릿</div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
                {TEMPLATES.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    className="py-side-item"
                    onClick={() => applyTemplate(tpl.id)}
                  >
                    <span className="py-side-name">{tpl.label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="py-side-section">
              <div className="py-side-title">
                <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                  <Package size={12} />
                  패키지 설치 (micropip)
                </span>
              </div>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 4, marginBottom: 6 }}>
                {QUICK_PACKAGES.map((pkg) => {
                  const done = installedPkgs.includes(pkg);
                  return (
                    <button
                      key={pkg}
                      type="button"
                      className={`sci-pill-btn ${done ? 'is-accent' : ''}`}
                      disabled={Boolean(installingPkg)}
                      onClick={() => void handleInstallPkg(pkg)}
                    >
                      {installingPkg === pkg ? '...' : pkg}
                    </button>
                  );
                })}
              </div>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  void handleInstallPkg(pkgDraft);
                }}
                style={{ display: 'flex', gap: 4 }}
              >
                <input
                  className="os-input"
                  style={{ flex: 1, minWidth: 0, height: 26, fontSize: 11.5 }}
                  placeholder="패키지명 (예: sympy)"
                  value={pkgDraft}
                  onChange={(e) => setPkgDraft(e.target.value)}
                />
                <button
                  type="submit"
                  className="os-btn"
                  style={{
                    height: 26,
                    fontSize: 11.5,
                    padding: '0 9px',
                    whiteSpace: 'nowrap',
                    flexShrink: 0,
                  }}
                  disabled={!pkgDraft.trim() || Boolean(installingPkg)}
                >
                  설치
                </button>
              </form>
            </div>

            {lastSavedAt && currentPath && (
              <div style={{ padding: '6px 10px', fontSize: 10.5, color: 'var(--text-muted)' }}>
                저장됨: {currentPath}
              </div>
            )}
          </aside>
        )}

        {/* Notebook Cells Column */}
        <div className="py-nb-canvas">
          <div className="py-nb-column">
            {cells.map((cell, index) => (
              <div
                key={cell.id}
                className={`py-cell-card ${cell.type === 'markdown' ? 'is-md' : 'is-code'}`}
              >
                <div className="py-cell-header">
                  <div className="py-cell-meta">
                    {cell.type === 'code' ? (
                      <>
                        <button
                          type="button"
                          className="py-run-btn"
                          data-cell-run={index}
                          disabled={cell.running}
                          onClick={() => void executeCell(cell.id)}
                          title="셀 실행 (Shift+Enter)"
                        >
                          {cell.running ? (
                            <Loader2 size={12} className="spin" />
                          ) : (
                            <Play size={11} fill="currentColor" />
                          )}
                        </button>
                        <span className="py-exec-badge">
                          [{cell.running ? '*' : cell.execCount ?? ' '}]
                        </span>
                        {cell.output && cell.output.durationMs > 0 && (
                          <span className="py-duration-tag">{cell.output.durationMs}ms</span>
                        )}
                      </>
                    ) : (
                      <button
                        type="button"
                        className="sci-chip"
                        onClick={() =>
                          setCells((prev) =>
                            prev.map((c) =>
                              c.id === cell.id ? { ...c, editingMd: !c.editingMd } : c
                            )
                          )
                        }
                      >
                        {cell.editingMd ? '미리보기' : '마크다운 편집'}
                      </button>
                    )}
                  </div>

                  <div className="py-cell-actions">
                    <button
                      type="button"
                      className="py-icon-mini"
                      onClick={() => addCell('code', cell.id)}
                      title="아래에 코드 셀 추가"
                    >
                      +
                    </button>
                    <button
                      type="button"
                      className="py-icon-mini"
                      onClick={() => moveCell(cell.id, -1)}
                      disabled={index === 0}
                      title="위로 이동"
                    >
                      <ArrowUp size={12} />
                    </button>
                    <button
                      type="button"
                      className="py-icon-mini"
                      onClick={() => moveCell(cell.id, 1)}
                      disabled={index === cells.length - 1}
                      title="아래로 이동"
                    >
                      <ArrowDown size={12} />
                    </button>
                    <button
                      type="button"
                      className="py-icon-mini is-danger"
                      onClick={() => deleteCell(cell.id)}
                      disabled={cells.length <= 1}
                      title="셀 삭제"
                    >
                      <Trash2 size={12} />
                    </button>
                  </div>
                </div>

                {cell.type === 'markdown' ? (
                  cell.editingMd ? (
                    <textarea
                      className="py-code-textarea"
                      rows={Math.max(3, cell.source.split('\n').length + 1)}
                      value={cell.source}
                      onChange={(e) =>
                        setCells((prev) =>
                          prev.map((c) =>
                            c.id === cell.id ? { ...c, source: e.target.value } : c
                          )
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && e.shiftKey) {
                          e.preventDefault();
                          setCells((prev) =>
                            prev.map((c) =>
                              c.id === cell.id ? { ...c, editingMd: false } : c
                            )
                          );
                        }
                      }}
                    />
                  ) : (
                    <div
                      className="py-md-preview"
                      onDoubleClick={() =>
                        setCells((prev) =>
                          prev.map((c) =>
                            c.id === cell.id ? { ...c, editingMd: true } : c
                          )
                        )
                      }
                      dangerouslySetInnerHTML={{
                        __html: sanitizeMarkdownHtml(
                          String(marked.parse(cell.source || '*빈 마크다운 셀*'))
                        ),
                      }}
                    />
                  )
                ) : (
                  <>
                    <textarea
                      className="py-code-textarea"
                      spellCheck={false}
                      rows={Math.max(2, cell.source.split('\n').length + 1)}
                      value={cell.source}
                      placeholder="# Python 코드를 입력하고 Shift+Enter로 실행하세요"
                      onChange={(e) =>
                        setCells((prev) =>
                          prev.map((c) =>
                            c.id === cell.id ? { ...c, source: e.target.value } : c
                          )
                        )
                      }
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' && (e.shiftKey || e.ctrlKey || e.metaKey)) {
                          e.preventDefault();
                          void executeCell(cell.id);
                        } else if (e.key === 'Tab') {
                          e.preventDefault();
                          const ta = e.currentTarget;
                          const start = ta.selectionStart;
                          const end = ta.selectionEnd;
                          const next = `${cell.source.slice(0, start)}    ${cell.source.slice(end)}`;
                          setCells((prev) =>
                            prev.map((c) => (c.id === cell.id ? { ...c, source: next } : c))
                          );
                          requestAnimationFrame(() => {
                            ta.selectionStart = ta.selectionEnd = start + 4;
                          });
                        }
                      }}
                    />

                    {/* Cell Output Block */}
                    {cell.output &&
                      (cell.output.stdout ||
                        cell.output.stderr ||
                        cell.output.resultText ||
                        cell.output.error ||
                        cell.output.images.length > 0) && (
                        <div className="py-output-box" data-cell-output={index}>
                          {cell.output.stdout && (
                            <pre className="py-out-stdout">{cell.output.stdout}</pre>
                          )}
                          {cell.output.stderr && (
                            <pre className="py-out-stderr">{cell.output.stderr}</pre>
                          )}
                          {cell.output.resultText && (
                            <pre className="py-out-result">Out[{cell.execCount}]: {cell.output.resultText}</pre>
                          )}
                          {cell.output.error && (
                            <pre className="py-out-error">{cell.output.error}</pre>
                          )}
                          {cell.output.images.map((src, imgIdx) => (
                            <div key={imgIdx} className="py-out-figure">
                              <img src={src} alt={`Matplotlib Figure ${imgIdx + 1}`} />
                              <button
                                type="button"
                                className="os-btn"
                                style={{ height: 24, fontSize: 11, marginTop: 6 }}
                                onClick={() => void handleSaveChartPng(src)}
                              >
                                <ImageDown size={12} />
                                <span>PNG VFS 저장</span>
                              </button>
                            </div>
                          ))}
                        </div>
                      )}
                  </>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
