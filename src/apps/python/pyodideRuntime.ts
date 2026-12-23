import type { VfsNode } from '../../os/types';

export const PYODIDE_VERSION = '0.27.4';
const PYODIDE_BASE_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
const PYODIDE_SCRIPT_URL = `${PYODIDE_BASE_URL}pyodide.js`;

interface PyodideFS {
  mkdirTree?: (path: string) => void;
  mkdir: (path: string) => void;
  writeFile: (path: string, data: string | Uint8Array) => void;
  analyzePath: (path: string) => { exists: boolean };
}

export interface PyodideInstance {
  runPythonAsync: (code: string) => Promise<unknown>;
  loadPackage: (names: string | string[]) => Promise<void>;
  loadPackagesFromImports: (code: string) => Promise<void>;
  globals: {
    get: (name: string) => unknown;
    set: (name: string, value: unknown) => void;
  };
  FS: PyodideFS;
}

declare global {
  interface Window {
    loadPyodide?: (config: { indexURL: string }) => Promise<PyodideInstance>;
  }
}

export interface CellExecutionResult {
  stdout: string;
  stderr: string;
  resultText: string | null;
  images: string[]; // data:image/png;base64,...
  error: string | null;
  durationMs: number;
}

let pyodidePromise: Promise<PyodideInstance> | null = null;
let loadedPackagesSet = new Set<string>();

function loadScriptOnce(url: string): Promise<void> {
  return new Promise((resolve, reject) => {
    if (window.loadPyodide) {
      resolve();
      return;
    }
    const existing = document.querySelector<HTMLScriptElement>(`script[src="${url}"]`);
    if (existing) {
      existing.addEventListener('load', () => resolve(), { once: true });
      existing.addEventListener('error', () => reject(new Error('Pyodide 스크립트를 불러오지 못했습니다.')), {
        once: true,
      });
      return;
    }
    const script = document.createElement('script');
    script.src = url;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () =>
      reject(new Error('Pyodide CDN에 연결할 수 없습니다. 네트워크 연결을 확인하세요.'));
    document.head.appendChild(script);
  });
}

const BOOTSTRAP_PYTHON = `
import ast
import base64
import io
import json
import sys
import traceback

__aether_ns__ = {"__name__": "__main__"}

def __aether_reset_kernel__():
    global __aether_ns__
    __aether_ns__ = {"__name__": "__main__"}
    if "matplotlib.pyplot" in sys.modules:
        try:
            sys.modules["matplotlib.pyplot"].close("all")
        except Exception:
            pass

def __aether_exec_cell__(code_str):
    stdout_buf = io.StringIO()
    stderr_buf = io.StringIO()
    old_out, old_err = sys.stdout, sys.stderr
    sys.stdout, sys.stderr = stdout_buf, stderr_buf

    result_text = None
    error_text = None
    images = []

    try:
        # Ensure matplotlib uses headless Agg backend if imported
        if "matplotlib" in sys.modules:
            try:
                sys.modules["matplotlib"].use("Agg")
            except Exception:
                pass

        tree = ast.parse(code_str, mode="exec")
        if tree.body and isinstance(tree.body[-1], ast.Expr):
            last_expr = tree.body.pop()
            if tree.body:
                exec(compile(tree, "<cell>", "exec"), __aether_ns__)
            val = eval(compile(ast.Expression(last_expr.value), "<cell>", "eval"), __aether_ns__)
            if val is not None:
                result_text = repr(val)
        else:
            exec(compile(tree, "<cell>", "exec"), __aether_ns__)

        # Auto-capture any open matplotlib figures as crisp base64 PNGs
        if "matplotlib.pyplot" in sys.modules:
            plt = sys.modules["matplotlib.pyplot"]
            fignums = plt.get_fignums()
            for num in fignums:
                fig = plt.figure(num)
                buf = io.BytesIO()
                fig.savefig(buf, format="png", dpi=140, bbox_inches="tight")
                buf.seek(0)
                b64 = base64.b64encode(buf.read()).decode("ascii")
                images.append("data:image/png;base64," + b64)
            if fignums:
                plt.close("all")
    except Exception:
        error_text = traceback.format_exc()
    finally:
        sys.stdout, sys.stderr = old_out, old_err

    return json.dumps({
        "stdout": stdout_buf.getvalue(),
        "stderr": stderr_buf.getvalue(),
        "resultText": result_text,
        "images": images,
        "error": error_text,
    })
`;

export async function getPyodide(
  onStatus?: (msg: string) => void
): Promise<PyodideInstance> {
  if (!pyodidePromise) {
    pyodidePromise = (async () => {
      onStatus?.('Pyodide WASM 런타임 다운로드 중...');
      await loadScriptOnce(PYODIDE_SCRIPT_URL);
      if (!window.loadPyodide) {
        throw new Error('Pyodide 로더를 찾을 수 없습니다.');
      }
      onStatus?.('Python 3.12 커널 초기화 중...');
      const instance = await window.loadPyodide({ indexURL: PYODIDE_BASE_URL });
      await instance.runPythonAsync(BOOTSTRAP_PYTHON);
      return instance;
    })().catch((err) => {
      pyodidePromise = null;
      throw err;
    });
  }
  return pyodidePromise;
}

function ensureDir(fs: PyodideFS, dirPath: string) {
  if (fs.mkdirTree) {
    fs.mkdirTree(dirPath);
    return;
  }
  const parts = dirPath.split('/').filter(Boolean);
  let cur = '';
  for (const p of parts) {
    cur += '/' + p;
    if (!fs.analyzePath(cur).exists) {
      fs.mkdir(cur);
    }
  }
}

/**
 * Mirrors AetherOS VFS folders and text/binary files into `/aether/...`
 * inside Pyodide's Emscripten filesystem so Python code can read them directly.
 */
export function syncVfsToPyodide(pyodide: PyodideInstance, nodes: Record<string, VfsNode>) {
  const fs = pyodide.FS;
  ensureDir(fs, '/aether');
  const all = Object.values(nodes);

  for (const node of all) {
    if (node.path === '/' || node.path.startsWith('/Trash')) continue;
    if (node.type === 'folder') {
      try {
        ensureDir(fs, `/aether${node.path}`);
      } catch {
        // Ignore existing dirs
      }
    }
  }

  for (const node of all) {
    if (node.type !== 'file' || node.path.startsWith('/Trash')) continue;
    if (node.size > 4 * 1024 * 1024) continue; // Skip very large media binaries
    const fullPath = `/aether${node.path}`;
    const parent = fullPath.slice(0, fullPath.lastIndexOf('/')) || '/aether';
    try {
      ensureDir(fs, parent);
      const content = node.content ?? '';
      if (content.startsWith('data:') && content.includes(';base64,')) {
        const b64 = content.slice(content.indexOf(',') + 1);
        const bin = atob(b64);
        const bytes = new Uint8Array(bin.length);
        for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        fs.writeFile(fullPath, bytes);
      } else {
        fs.writeFile(fullPath, content);
      }
    } catch {
      // Skip non-writable paths
    }
  }
}

export async function runPythonCell(
  code: string,
  nodes: Record<string, VfsNode>,
  onStatus?: (msg: string) => void
): Promise<CellExecutionResult> {
  const start = performance.now();
  const pyodide = await getPyodide(onStatus);
  syncVfsToPyodide(pyodide, nodes);

  // Auto-load standard scientific packages imported in the cell (numpy, matplotlib, etc.)
  try {
    onStatus?.('필요한 패키지 확인 중...');
    await pyodide.loadPackagesFromImports(code);
  } catch {
    // Let Python report normal ImportError if not a built-in Pyodide package
  }

  onStatus?.('셀 실행 중...');
  pyodide.globals.set('__aether_cell_code__', code);
  const rawJson = (await pyodide.runPythonAsync(
    '__aether_exec_cell__(__aether_cell_code__)'
  )) as string;

  const parsed = JSON.parse(rawJson) as Omit<CellExecutionResult, 'durationMs'>;
  return {
    ...parsed,
    durationMs: Math.max(1, Math.round(performance.now() - start)),
  };
}

export async function installPythonPackage(
  pkgName: string,
  onStatus?: (msg: string) => void
): Promise<void> {
  const clean = pkgName.trim();
  if (!clean) return;
  const pyodide = await getPyodide(onStatus);
  onStatus?.(`'${clean}' 설치 중...`);
  try {
    await pyodide.loadPackage(clean);
  } catch {
    await pyodide.loadPackage('micropip');
    pyodide.globals.set('__aether_pkg_name__', clean);
    await pyodide.runPythonAsync(`
import micropip
await micropip.install(__aether_pkg_name__)
`);
  }
  loadedPackagesSet.add(clean);
}

export function getInstalledPythonPackages(): string[] {
  return Array.from(loadedPackagesSet);
}

export async function restartPythonKernel(): Promise<void> {
  if (!pyodidePromise) return;
  const pyodide = await pyodidePromise;
  await pyodide.runPythonAsync('__aether_reset_kernel__()');
}
