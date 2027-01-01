import {
  ArrowUpDown,
  ChevronDown,
  ChevronRight,
  Download,
  ExternalLink,
  FilePlus,
  FileSpreadsheet,
  FileText,
  Plus,
  Save,
  Search,
  Upload,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsFiles } from '../../os/store/useVfsSelectors';
import { useVfsStore } from '../../os/store/useVfsStore';
import type { VfsNode, WindowInstance } from '../../os/types';
import { getExtension, isEncryptedNode } from '../../os/vfs/pathUtils';

const isViewableDataNode = (n: VfsNode) => {
  if (n.type !== 'file' || n.path.startsWith('/Trash/') || isEncryptedNode(n)) return false;
  const ext = getExtension(n.name);
  return ['csv', 'tsv', 'json', 'pdf'].includes(ext) || n.mimeType === 'application/pdf';
};
const sortByNameKo = (a: VfsNode, b: VfsNode) => a.name.localeCompare(b.name, 'ko');

function parseDelimitedText(raw: string, delimiter = ','): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < raw.length; i++) {
    const ch = raw[i];
    const next = raw[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field);
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n') {
      row.push(field);
      rows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }
  if (field.length > 0 || row.length > 0) {
    row.push(field);
    rows.push(row);
  }
  return rows.filter((r) => !(r.length === 1 && r[0] === ''));
}

function serializeCsv(rows: string[][], delimiter = ','): string {
  return rows
    .map((r) =>
      r
        .map((cell) => {
          if (cell.includes('"') || cell.includes(delimiter) || cell.includes('\n')) {
            return `"${cell.replace(/"/g, '""')}"`;
          }
          return cell;
        })
        .join(delimiter)
    )
    .join('\n');
}

function JsonTreeNode({ label, value, depth = 0 }: { label?: string; value: unknown; depth?: number }) {
  const [open, setOpen] = useState(depth < 2);

  if (value === null || typeof value !== 'object') {
    const color =
      typeof value === 'number'
        ? '#38bdf8'
        : typeof value === 'boolean'
          ? '#fbbf24'
          : value === null
            ? '#94a3b8'
            : '#34d399';
    return (
      <div style={{ paddingLeft: depth * 14, fontFamily: 'var(--font-mono)', fontSize: 12.5, lineHeight: 1.65 }}>
        {label !== undefined && <span style={{ color: 'var(--text-secondary)' }}>{label}: </span>}
        <span style={{ color }}>{JSON.stringify(value)}</span>
      </div>
    );
  }

  const isArr = Array.isArray(value);
  const entries = isArr
    ? (value as unknown[]).map((v, i) => [String(i), v] as const)
    : Object.entries(value as Record<string, unknown>);

  return (
    <div style={{ paddingLeft: depth > 0 ? 14 : 0 }}>
      <button
        type="button"
        onClick={() => setOpen(!open)}
        style={{
          display: 'inline-flex',
          alignItems: 'center',
          gap: 4,
          border: 'none',
          background: 'transparent',
          color: 'var(--text-primary)',
          fontFamily: 'var(--font-mono)',
          fontSize: 12.5,
          cursor: 'pointer',
          padding: '2px 0',
        }}
      >
        {open ? <ChevronDown size={13} /> : <ChevronRight size={13} />}
        {label !== undefined && <span style={{ color: 'var(--text-secondary)' }}>{label}:</span>}
        <span style={{ color: 'var(--text-muted)' }}>
          {isArr ? `Array(${entries.length})` : `Object{${entries.length}}`}
        </span>
      </button>
      {open && (
        <div>
          {entries.map(([k, v]) => (
            <JsonTreeNode key={k} label={k} value={v} depth={depth + 1} />
          ))}
        </div>
      )}
    </div>
  );
}

export function DataViewerApp({ win }: { win: WindowInstance }) {
  const getNode = useVfsStore((s) => s.getNode);
  const writeFile = useVfsStore((s) => s.writeFile);
  const createFile = useVfsStore((s) => s.createFile);
  const importExternalFiles = useVfsStore((s) => s.importExternalFiles);
  const notify = useSystemStore((s) => s.notify);

  const viewableFiles = useVfsFiles(isViewableDataNode, sortByNameKo);

  const [activePath, setActivePath] = useState<string | null>(
    win.payload?.filePath ?? viewableFiles[0]?.path ?? null
  );
  const [gridRows, setGridRows] = useState<string[][]>([]);
  const [dirty, setDirty] = useState(false);
  const [filterQuery, setFilterQuery] = useState('');
  const [sortCol, setSortCol] = useState<{ idx: number; asc: boolean } | null>(null);
  const [pdfBlobUrl, setPdfBlobUrl] = useState<string | null>(null);

  const uploadInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (win.payload?.filePath) {
      setActivePath(win.payload.filePath);
    }
  }, [win.payload?.filePath]);

  const currentNode = activePath
    ? (viewableFiles.find((f) => f.path === activePath) ?? getNode(activePath) ?? null)
    : viewableFiles[0] ?? null;
  const ext = currentNode ? getExtension(currentNode.name) : '';
  const isCsv = ext === 'csv' || ext === 'tsv';
  const isPdf = ext === 'pdf' || currentNode?.mimeType === 'application/pdf';
  const isJson = ext === 'json';

  // Sync CSV table state when file changes
  useEffect(() => {
    setSortCol(null);
    setFilterQuery('');
    setDirty(false);
    if (currentNode && isCsv) {
      const delim = ext === 'tsv' ? '\t' : ',';
      const parsed = parseDelimitedText(currentNode.content ?? '', delim);
      setGridRows(parsed.length > 0 ? parsed : [['컬럼 1', '컬럼 2'], ['', '']]);
    } else {
      setGridRows([]);
    }
  }, [currentNode?.path, currentNode?.content, isCsv, ext]);

  // Convert PDF DataURL to ObjectURL so browser PDF engine renders smoothly
  useEffect(() => {
    if (!currentNode || !isPdf || !currentNode.content) {
      setPdfBlobUrl(null);
      return;
    }
    let revokedUrl: string | null = null;
    if (currentNode.content.startsWith('data:')) {
      fetch(currentNode.content)
        .then((r) => r.blob())
        .then((b) => {
          const pdfBlob = new Blob([b], { type: 'application/pdf' });
          const url = URL.createObjectURL(pdfBlob);
          revokedUrl = url;
          setPdfBlobUrl(url);
        })
        .catch(() => setPdfBlobUrl(currentNode.content ?? null));
    } else {
      setPdfBlobUrl(currentNode.content);
    }
    return () => {
      if (revokedUrl) URL.revokeObjectURL(revokedUrl);
    };
  }, [currentNode, isPdf]);

  const saveCsv = async () => {
    if (!currentNode || !isCsv) return;
    const delim = ext === 'tsv' ? '\t' : ',';
    await writeFile(currentNode.path, serializeCsv(gridRows, delim));
    setDirty(false);
    notify('표 데이터 저장됨', `'${currentNode.name}' 변경사항이 저장되었습니다.`, 'success');
  };

  const headers = gridRows[0] ?? [];
  const bodyRowsWithIndex = useMemo(() => {
    const items = gridRows.slice(1).map((cells, idx) => ({ realIdx: idx + 1, cells }));
    const q = filterQuery.trim().toLowerCase();
    const filtered = q
      ? items.filter((r) => r.cells.some((c) => c.toLowerCase().includes(q)))
      : items;

    if (!sortCol) return filtered;
    return [...filtered].sort((a, b) => {
      const va = a.cells[sortCol.idx] ?? '';
      const vb = b.cells[sortCol.idx] ?? '';
      const na = Number(va.replace(/,/g, ''));
      const nb = Number(vb.replace(/,/g, ''));
      const cmp =
        !Number.isNaN(na) && !Number.isNaN(nb) && va !== '' && vb !== ''
          ? na - nb
          : va.localeCompare(vb, 'ko');
      return sortCol.asc ? cmp : -cmp;
    });
  }, [gridRows, filterQuery, sortCol]);

  // Numeric column sums
  const columnSums = useMemo(() => {
    return headers.map((_, cIdx) => {
      let sum = 0;
      let numericCount = 0;
      for (let r = 1; r < gridRows.length; r++) {
        const raw = (gridRows[r][cIdx] ?? '').replace(/,/g, '').trim();
        if (raw !== '' && !Number.isNaN(Number(raw))) {
          sum += Number(raw);
          numericCount++;
        }
      }
      return numericCount > 0 ? sum : null;
    });
  }, [headers, gridRows]);

  const parsedJson = useMemo(() => {
    if (!currentNode || !isJson) return null;
    try {
      return { ok: true as const, data: JSON.parse(currentNode.content ?? 'null') as unknown };
    } catch (e) {
      return { ok: false as const, error: (e as Error).message };
    }
  }, [currentNode, isJson]);

  return (
    <div
      style={{ display: 'flex', flexDirection: 'column', flex: 1, minHeight: 0 }}
      onKeyDown={(e) => {
        if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 's' && isCsv) {
          e.preventDefault();
          void saveCsv();
        }
      }}
    >
      <div className="app-toolbar">
        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          <button
            type="button"
            className="os-btn"
            onClick={async () => {
              const created = await createFile(
                '/Documents',
                '새 데이터표.csv',
                '항목,분류,수량,금액\n샘플 A,기본,2,15000\n샘플 B,추가,1,24000'
              );
              setActivePath(created.path);
            }}
          >
            <FilePlus size={13.5} />
            <span>새 CSV 표</span>
          </button>

          <button
            type="button"
            className="os-btn"
            onClick={() => uploadInputRef.current?.click()}
          >
            <Upload size={13.5} />
            <span>PDF / CSV 업로드</span>
          </button>
          <input
            ref={uploadInputRef}
            type="file"
            accept=".pdf,.csv,.tsv,.json"
            style={{ display: 'none' }}
            onChange={async (e) => {
              if (e.target.files?.length) {
                const firstName = e.target.files[0].name;
                await importExternalFiles(e.target.files, '/Documents');
                setActivePath(`/Documents/${firstName}`);
                e.target.value = '';
              }
            }}
          />

          {isCsv && (
            <>
              <button
                type="button"
                className="os-btn"
                onClick={() => {
                  const cols = Math.max(1, headers.length);
                  setGridRows((prev) => [...prev, Array.from({ length: cols }, () => '')]);
                  setDirty(true);
                }}
              >
                <Plus size={13.5} />
                <span>행 추가</span>
              </button>
              <button
                type="button"
                className="os-btn os-btn-primary"
                disabled={!dirty}
                onClick={() => void saveCsv()}
              >
                <Save size={13.5} />
                <span>저장 {dirty ? '•' : ''}</span>
              </button>
            </>
          )}
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
          {isCsv && (
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <Search
                size={13}
                style={{ position: 'absolute', left: 8, opacity: 0.5, pointerEvents: 'none' }}
              />
              <input
                className="os-input"
                placeholder="표 내용 필터..."
                value={filterQuery}
                onChange={(e) => setFilterQuery(e.target.value)}
                style={{ width: 150, paddingLeft: 26 }}
              />
            </div>
          )}

          {isPdf && pdfBlobUrl && (
            <>
              <a
                href={pdfBlobUrl}
                target="_blank"
                rel="noreferrer"
                className="os-btn"
                style={{ textDecoration: 'none' }}
              >
                <ExternalLink size={13} />
                <span>새 탭 열기</span>
              </a>
              <a
                href={pdfBlobUrl}
                download={currentNode?.name}
                className="os-btn os-btn-primary"
                style={{ textDecoration: 'none' }}
              >
                <Download size={13} />
                <span>다운로드</span>
              </a>
            </>
          )}
        </div>
      </div>

      <div className="app-split">
        <aside className="app-sidebar" style={{ width: 196, minWidth: 176 }}>
          <div className="sidebar-section-label">데이터 & PDF ({viewableFiles.length})</div>
          {viewableFiles.map((f) => {
            const fExt = getExtension(f.name);
            return (
              <button
                key={f.path}
                type="button"
                className={`sidebar-nav-btn ${currentNode?.path === f.path ? 'is-active' : ''}`}
                onClick={() => setActivePath(f.path)}
              >
                {fExt === 'pdf' ? <FileText size={14} color="#fb7185" /> : <FileSpreadsheet size={14} color="#34d399" />}
                <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                  {f.name}
                </span>
              </button>
            );
          })}
        </aside>

        <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
          {!currentNode ? (
            <div
              style={{
                flex: 1,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                color: 'var(--text-muted)',
                fontSize: 13,
              }}
            >
              PDF, CSV 또는 JSON 파일을 선택하거나 업로드해 보세요.
            </div>
          ) : isPdf ? (
            pdfBlobUrl ? (
              <iframe
                title={currentNode.name}
                src={pdfBlobUrl}
                style={{ width: '100%', height: '100%', border: 'none', background: 'var(--surface-panel)' }}
              />
            ) : (
              <div style={{ padding: 24, fontSize: 13 }}>PDF 문서를 준비하는 중...</div>
            )
          ) : isCsv ? (
            <div style={{ flex: 1, overflow: 'auto', padding: 14 }}>
              <table
                style={{
                  width: '100%',
                  borderCollapse: 'collapse',
                  fontSize: 12.5,
                  border: '1px solid var(--border-subtle)',
                }}
              >
                <thead>
                  <tr style={{ background: 'var(--surface-panel-active)' }}>
                    <th style={{ width: 38, padding: '8px 6px', border: '1px solid var(--border-subtle)', color: 'var(--text-muted)' }}>
                      #
                    </th>
                    {headers.map((h, cIdx) => (
                      <th
                        key={cIdx}
                        style={{
                          padding: '7px 10px',
                          border: '1px solid var(--border-subtle)',
                          textAlign: 'left',
                        }}
                      >
                        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 6 }}>
                          <input
                            value={h}
                            onChange={(e) => {
                              const val = e.target.value;
                              setGridRows((prev) =>
                                prev.map((r, rI) =>
                                  rI === 0 ? r.map((c, cI) => (cI === cIdx ? val : c)) : r
                                )
                              );
                              setDirty(true);
                            }}
                            style={{
                              border: 'none',
                              background: 'transparent',
                              color: 'var(--text-primary)',
                              fontWeight: 700,
                              fontSize: 12.5,
                              width: '100%',
                              outline: 'none',
                            }}
                          />
                          <button
                            type="button"
                            className="win-tool-btn"
                            style={{ width: 20, height: 20 }}
                            title="이 컬럼 기준 정렬"
                            onClick={() =>
                              setSortCol((prev) =>
                                prev?.idx === cIdx ? { idx: cIdx, asc: !prev.asc } : { idx: cIdx, asc: true }
                              )
                            }
                          >
                            <ArrowUpDown size={12} />
                          </button>
                        </div>
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {bodyRowsWithIndex.map((rowObj, dispIdx) => (
                    <tr key={rowObj.realIdx}>
                      <td
                        style={{
                          textAlign: 'center',
                          fontSize: 11,
                          color: 'var(--text-muted)',
                          border: '1px solid var(--border-subtle)',
                          background: 'var(--surface-panel)',
                        }}
                      >
                        {dispIdx + 1}
                      </td>
                      {headers.map((_, cIdx) => (
                        <td
                          key={cIdx}
                          style={{
                            border: '1px solid var(--border-subtle)',
                            padding: 0,
                          }}
                        >
                          <input
                            value={rowObj.cells[cIdx] ?? ''}
                            onChange={(e) => {
                              const val = e.target.value;
                              setGridRows((prev) =>
                                prev.map((r, rI) => {
                                  if (rI !== rowObj.realIdx) return r;
                                  const copy = [...r];
                                  while (copy.length <= cIdx) copy.push('');
                                  copy[cIdx] = val;
                                  return copy;
                                })
                              );
                              setDirty(true);
                            }}
                            style={{
                              width: '100%',
                              padding: '7px 10px',
                              border: 'none',
                              background: 'transparent',
                              color: 'var(--text-primary)',
                              fontSize: 12.5,
                              outline: 'none',
                            }}
                          />
                        </td>
                      ))}
                    </tr>
                  ))}
                </tbody>
                {columnSums.some((s) => s !== null) && (
                  <tfoot>
                    <tr style={{ background: 'var(--surface-panel)', fontWeight: 700 }}>
                      <td style={{ textAlign: 'center', padding: '7px 6px', border: '1px solid var(--border-subtle)', fontSize: 11 }}>
                        합계
                      </td>
                      {columnSums.map((sum, idx) => (
                        <td
                          key={idx}
                          style={{
                            padding: '7px 10px',
                            border: '1px solid var(--border-subtle)',
                            color: sum !== null ? 'var(--accent)' : 'var(--text-muted)',
                            fontFamily: 'var(--font-mono)',
                          }}
                        >
                          {sum !== null ? sum.toLocaleString('ko-KR') : '-'}
                        </td>
                      ))}
                    </tr>
                  </tfoot>
                )}
              </table>
            </div>
          ) : isJson && parsedJson ? (
            <div style={{ flex: 1, overflow: 'auto', padding: 18 }}>
              {parsedJson.ok ? (
                <JsonTreeNode value={parsedJson.data} />
              ) : (
                <div style={{ color: '#fb7185', fontSize: 13 }}>
                  JSON 파싱 오류: {parsedJson.error}
                </div>
              )}
            </div>
          ) : null}
        </div>
      </div>
    </div>
  );
}
