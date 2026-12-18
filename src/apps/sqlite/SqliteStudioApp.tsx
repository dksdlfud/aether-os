import {
  CheckCircle2,
  Database,
  Download,
  FilePlus2,
  FolderOpen,
  Loader2,
  Play,
  Save,
  SaveAll,
  Table2,
  Upload,
  X,
} from 'lucide-react';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import initSqlJs, { type Database as SqlJsDatabase, type QueryExecResult, type SqlJsStatic } from 'sql.js';
import sqlWasmUrl from 'sql.js/dist/sql-wasm.wasm?url';
import { useSystemStore } from '../../os/store/useSystemStore';
import { useVfsStore } from '../../os/store/useVfsStore';
import { useWindowStore } from '../../os/store/useWindowStore';
import type { WindowInstance } from '../../os/types';
import {
  formatBytes,
  getBaseName,
  getExtension,
  isEncryptedNode,
  joinPath,
} from '../../os/vfs/pathUtils';
import { dataUrlToUint8, downloadBytes, uint8ToDataUrl } from '../office/officeUtils';

const SQLITE_MIME = 'application/x-sqlite3';

const SAMPLE_SQL = `CREATE TABLE projects (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  name TEXT NOT NULL,
  status TEXT NOT NULL,
  stars INTEGER DEFAULT 0,
  updated_at TEXT DEFAULT CURRENT_TIMESTAMP
);

INSERT INTO projects (name, status, stars) VALUES
  ('AetherOS Shell', 'done', 128),
  ('BetterOffice WASM', 'done', 94),
  ('SQLite Studio', 'in_progress', 62),
  ('CyberChef Bridge', 'planned', 45);
`;

export default function SqliteStudioApp({ win }: { win: WindowInstance }) {
  const notify = useSystemStore((s) => s.notify);
  const nodes = useVfsStore((s) => s.nodes);
  const getNode = useVfsStore((s) => s.getNode);
  const writeFile = useVfsStore((s) => s.writeFile);
  const getUniquePath = useVfsStore((s) => s.getUniquePath);
  const updateWindowTitle = useWindowStore((s) => s.updateWindowTitle);

  const sqlRef = useRef<SqlJsStatic | null>(null);
  const dbRef = useRef<SqlJsDatabase | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const loadedPathRef = useRef<string | null | undefined>(undefined);

  const [engineReady, setEngineReady] = useState(false);
  const [engineError, setEngineError] = useState<string | null>(null);

  const [currentPath, setCurrentPath] = useState<string | null>(null);
  const [dbName, setDbName] = useState('sample.sqlite');
  const [tables, setTables] = useState<string[]>([]);
  const [query, setQuery] = useState('SELECT * FROM projects ORDER BY stars DESC;');
  const [results, setResults] = useState<QueryExecResult[]>([]);
  const [queryError, setQueryError] = useState<string | null>(null);
  const [execInfo, setExecInfo] = useState<string | null>(null);
  const [lastSavedAt, setLastSavedAt] = useState<number | null>(null);

  const [showVfsDrawer, setShowVfsDrawer] = useState(false);
  const [saveAsOpen, setSaveAsOpen] = useState(false);
  const [saveAsDir, setSaveAsDir] = useState<'/Documents' | '/Desktop'>('/Documents');
  const [saveAsName, setSaveAsName] = useState('database');

  const sqliteFiles = useMemo(
    () =>
      Object.values(nodes)
        .filter((n) => {
          if (n.type !== 'file' || n.path.startsWith('/Trash/') || isEncryptedNode(n)) return false;
          const ext = getExtension(n.name);
          return ext === 'sqlite' || ext === 'db' || ext === 'sqlite3';
        })
        .sort((a, b) => b.updatedAt - a.updatedAt),
    [nodes]
  );

  const refreshTables = useCallback(() => {
    const db = dbRef.current;
    if (!db) {
      setTables([]);
      return;
    }
    try {
      const res = db.exec(
        "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;"
      );
      const list = res[0]?.values.map((row) => String(row[0])) ?? [];
      setTables(list);
    } catch {
      setTables([]);
    }
  }, []);

  const runSql = useCallback(
    (sqlText: string) => {
      const db = dbRef.current;
      if (!db || !sqlText.trim()) return;
      setQueryError(null);
      const t0 = performance.now();
      try {
        const res = db.exec(sqlText);
        const ms = (performance.now() - t0).toFixed(1);
        setResults(res);
        const totalRows = res.reduce((acc, r) => acc + r.values.length, 0);
        setExecInfo(`${res.length > 0 ? `${totalRows}행 조회` : '실행 완료'} · ${ms}ms`);
        refreshTables();
      } catch (err) {
        setResults([]);
        setExecInfo(null);
        setQueryError(err instanceof Error ? err.message : 'SQL 실행 오류');
      }
    },
    [refreshTables]
  );

  const mountDb = useCallback(
    (bytes: Uint8Array | null, name: string, path: string | null, seedSample = false) => {
      const SQL = sqlRef.current;
      if (!SQL) return;
      dbRef.current?.close();
      const db = bytes ? new SQL.Database(bytes) : new SQL.Database();
      if (seedSample) {
        db.run(SAMPLE_SQL);
      }
      dbRef.current = db;
      setCurrentPath(path);
      setDbName(name);
      setSaveAsName(name.replace(/\.(sqlite3?|db)$/i, '') || 'database');
      setShowVfsDrawer(false);
      setSaveAsOpen(false);
      setQueryError(null);
      updateWindowTitle(win.id, `SQLite Studio — ${name}`);
      refreshTables();

      if (seedSample) {
        const initialQuery = 'SELECT * FROM projects ORDER BY stars DESC;';
        setQuery(initialQuery);
        runSql(initialQuery);
      } else {
        const res = db.exec(
          "SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' ORDER BY name;"
        );
        const firstTable = res[0]?.values[0]?.[0];
        if (firstTable) {
          const q = `SELECT * FROM "${String(firstTable)}" LIMIT 100;`;
          setQuery(q);
          runSql(q);
        } else {
          setQuery('-- 새 SQLite 데이터베이스입니다.\n-- CREATE TABLE ... 구문을 실행해 보세요.');
          setResults([]);
          setExecInfo('빈 데이터베이스');
        }
      }
    },
    [refreshTables, runSql, updateWindowTitle, win.id]
  );

  // Initialize sql.js WASM engine once
  useEffect(() => {
    let cancelled = false;
    initSqlJs({ locateFile: () => sqlWasmUrl })
      .then((SQL) => {
        if (cancelled) return;
        sqlRef.current = SQL;
        setEngineReady(true);
      })
      .catch((err) => {
        if (cancelled) return;
        setEngineError(err instanceof Error ? err.message : 'SQLite WASM 로드 실패');
      });
    return () => {
      cancelled = true;
      dbRef.current?.close();
      dbRef.current = null;
    };
  }, []);

  // Open initial DB once engine is ready
  useEffect(() => {
    if (!engineReady) return;
    const reqPath = win.payload?.filePath ?? null;
    if (loadedPathRef.current === reqPath) return;
    loadedPathRef.current = reqPath;
    if (reqPath) {
      const node = getNode(reqPath);
      if (node && node.type === 'file' && node.content) {
        mountDb(dataUrlToUint8(node.content), node.name, node.path, false);
        return;
      }
    }
    mountDb(null, 'sample.sqlite', null, true);
  }, [engineReady, getNode, mountDb, win.payload?.filePath]);

  const saveToPath = useCallback(
    async (targetPath: string) => {
      const db = dbRef.current;
      if (!db) return;
      try {
        const bytes = db.export();
        await writeFile(targetPath, uint8ToDataUrl(bytes, SQLITE_MIME), SQLITE_MIME);
        const savedName = getBaseName(targetPath);
        setCurrentPath(targetPath);
        setDbName(savedName);
        setLastSavedAt(Date.now());
        setSaveAsOpen(false);
        updateWindowTitle(win.id, `SQLite Studio — ${savedName}`);
        notify('DB 저장 완료', `'${targetPath}'에 저장했습니다.`, 'success');
      } catch (err) {
        notify('저장 실패', err instanceof Error ? err.message : 'DB 저장 오류', 'warning');
      }
    },
    [notify, updateWindowTitle, win.id, writeFile]
  );

  const handleQuickSave = useCallback(() => {
    if (currentPath) {
      void saveToPath(currentPath);
    } else {
      setSaveAsOpen(true);
    }
  }, [currentPath, saveToPath]);

  const handleConfirmSaveAs = useCallback(
    (e: React.FormEvent) => {
      e.preventDefault();
      const stem =
        saveAsName
          .trim()
          .replace(/[/\\:*?"<>|]/g, '_')
          .replace(/\.(sqlite3?|db)$/i, '') || 'database';
      const desired = joinPath(saveAsDir, `${stem}.sqlite`);
      const target = getNode(desired) ? getUniquePath(saveAsDir, `${stem}.sqlite`) : desired;
      void saveToPath(target);
    },
    [getNode, getUniquePath, saveAsDir, saveAsName, saveToPath]
  );

  const handleDownloadDb = useCallback(() => {
    const db = dbRef.current;
    if (!db) return;
    downloadBytes(db.export(), dbName, SQLITE_MIME);
  }, [dbName]);

  const handleExportCsv = useCallback(() => {
    const first = results[0];
    if (!first) return;
    const esc = (v: unknown) => {
      const s = v === null || v === undefined ? '' : String(v);
      return /[",\n]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
    };
    const lines = [
      first.columns.map(esc).join(','),
      ...first.values.map((row) => row.map(esc).join(',')),
    ];
    downloadBytes(new TextEncoder().encode(lines.join('\n')), 'query-result.csv', 'text/csv');
  }, [results]);

  return (
    <div
      style={{
        display: 'flex',
        flexDirection: 'column',
        width: '100%',
        height: '100%',
        background: 'var(--surface-window)',
        color: 'var(--text-primary)',
        overflow: 'hidden',
      }}
    >
      {/* Toolbar */}
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: 5,
          padding: '5px 8px',
          borderBottom: '1px solid var(--border-subtle)',
          background: 'var(--surface-titlebar)',
          flexShrink: 0,
          flexWrap: 'wrap',
        }}
      >
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          disabled={!engineReady}
          onClick={() => mountDb(null, 'new.sqlite', null, false)}
        >
          <FilePlus2 size={13} />
          <span>새 DB</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          disabled={!engineReady}
          onClick={() => mountDb(null, 'sample.sqlite', null, true)}
        >
          <Database size={13} />
          <span>샘플</span>
        </button>
        <button
          type="button"
          className={`os-btn ${showVfsDrawer ? 'os-btn-primary' : ''}`}
          style={{ height: 26, fontSize: 11.5 }}
          onClick={() => setShowVfsDrawer((v) => !v)}
        >
          <FolderOpen size={13} />
          <span>VFS 열기 ({sqliteFiles.length})</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          disabled={!engineReady}
          onClick={() => fileInputRef.current?.click()}
        >
          <Upload size={13} />
          <span>PC 열기</span>
        </button>
        <input
          ref={fileInputRef}
          type="file"
          accept=".sqlite,.sqlite3,.db"
          style={{ display: 'none' }}
          onChange={async (e) => {
            const f = e.target.files?.[0];
            if (f) {
              mountDb(new Uint8Array(await f.arrayBuffer()), f.name, null, false);
              e.target.value = '';
            }
          }}
        />
        <button
          type="button"
          className="os-btn os-btn-primary"
          style={{ height: 26, fontSize: 11.5 }}
          disabled={!engineReady}
          onClick={handleQuickSave}
        >
          <Save size={13} />
          <span>VFS 저장</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          disabled={!engineReady}
          onClick={() => setSaveAsOpen((v) => !v)}
        >
          <SaveAll size={13} />
          <span>다른 이름</span>
        </button>
        <button
          type="button"
          className="os-btn"
          style={{ height: 26, fontSize: 11.5 }}
          disabled={!engineReady}
          onClick={handleDownloadDb}
        >
          <Download size={13} />
          <span>다운로드</span>
        </button>

        <div
          style={{
            flex: 1,
            minWidth: 80,
            fontSize: 11.5,
            color: 'var(--text-secondary)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'flex-end',
            gap: 5,
            overflow: 'hidden',
            textOverflow: 'ellipsis',
            whiteSpace: 'nowrap',
          }}
        >
          {lastSavedAt ? (
            <>
              <CheckCircle2 size={12} color="#22c55e" />
              <span>{currentPath}</span>
            </>
          ) : (
            <span>{currentPath ?? `${dbName} (메모리)`}</span>
          )}
        </div>
      </div>

      {saveAsOpen && (
        <form
          onSubmit={handleConfirmSaveAs}
          style={{
            display: 'flex',
            alignItems: 'center',
            gap: 6,
            padding: '6px 10px',
            borderBottom: '1px solid var(--border-subtle)',
            background: 'var(--surface-panel)',
            flexShrink: 0,
            flexWrap: 'wrap',
          }}
        >
          <span style={{ fontSize: 11.5, fontWeight: 600 }}>저장 위치</span>
          <select
            className="os-input"
            style={{ height: 26, fontSize: 11.5, width: 120 }}
            value={saveAsDir}
            onChange={(e) => setSaveAsDir(e.target.value as '/Documents' | '/Desktop')}
          >
            <option value="/Documents">/Documents</option>
            <option value="/Desktop">/Desktop</option>
          </select>
          <input
            className="os-input"
            style={{ height: 26, fontSize: 11.5, flex: 1, minWidth: 150 }}
            value={saveAsName}
            onChange={(e) => setSaveAsName(e.target.value)}
            autoFocus
          />
          <span style={{ fontSize: 11.5, color: 'var(--text-secondary)' }}>.sqlite</span>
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

      {!engineReady ? (
        <div style={{ flex: 1, display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, fontSize: 13 }}>
          {engineError ? (
            <span style={{ color: '#f43f5e' }}>{engineError}</span>
          ) : (
            <>
              <Loader2 size={18} className="spin" />
              <span>SQLite WASM 엔진 준비 중...</span>
            </>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flex: 1, minHeight: 0, overflow: 'hidden' }}>
          {/* Left sidebar: VFS drawer or Tables */}
          <aside
            style={{
              width: 210,
              flexShrink: 0,
              borderRight: '1px solid var(--border-subtle)',
              background: 'var(--surface-sidebar)',
              display: 'flex',
              flexDirection: 'column',
              overflow: 'hidden',
            }}
          >
            <div
              style={{
                padding: '8px 10px',
                borderBottom: '1px solid var(--border-subtle)',
                fontSize: 11.5,
                fontWeight: 600,
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <span>{showVfsDrawer ? 'VFS .sqlite / .db' : `테이블 (${tables.length})`}</span>
              {showVfsDrawer && (
                <button
                  type="button"
                  className="os-btn"
                  style={{ width: 20, height: 20, padding: 0, justifyContent: 'center' }}
                  onClick={() => setShowVfsDrawer(false)}
                >
                  <X size={11} />
                </button>
              )}
            </div>
            <div style={{ flex: 1, overflowY: 'auto', padding: 6 }}>
              {showVfsDrawer ? (
                sqliteFiles.length === 0 ? (
                  <div style={{ padding: 10, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                    저장된 DB 파일이 없습니다.
                  </div>
                ) : (
                  sqliteFiles.map((n) => (
                    <button
                      key={n.path}
                      type="button"
                      onClick={() => n.content && mountDb(dataUrlToUint8(n.content), n.name, n.path, false)}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '7px 8px',
                        borderRadius: 6,
                        border: 'none',
                        background: n.path === currentPath ? 'var(--accent-soft)' : 'transparent',
                        color: 'var(--text-primary)',
                        cursor: 'pointer',
                        marginBottom: 2,
                      }}
                    >
                      <div style={{ fontSize: 12, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {n.name}
                      </div>
                      <div style={{ fontSize: 10, color: 'var(--text-secondary)' }}>
                        {formatBytes(n.size)}
                      </div>
                    </button>
                  ))
                )
              ) : tables.length === 0 ? (
                <div style={{ padding: 10, fontSize: 11.5, color: 'var(--text-secondary)' }}>
                  테이블이 없습니다.
                </div>
              ) : (
                tables.map((t) => (
                  <button
                    key={t}
                    type="button"
                    onClick={() => {
                      const q = `SELECT * FROM "${t}" LIMIT 100;`;
                      setQuery(q);
                      runSql(q);
                    }}
                    style={{
                      width: '100%',
                      textAlign: 'left',
                      padding: '6px 8px',
                      borderRadius: 6,
                      border: 'none',
                      background: 'transparent',
                      color: 'var(--text-primary)',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: 6,
                      fontSize: 12,
                    }}
                  >
                    <Table2 size={13} color="var(--accent-text)" />
                    <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{t}</span>
                  </button>
                ))
              )}
            </div>
          </aside>

          {/* Right: SQL editor + Results */}
          <div style={{ flex: 1, minWidth: 0, display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>
            <div style={{ padding: 10, borderBottom: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: 6 }}>
              <textarea
                className="os-input"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={(e) => {
                  if ((e.ctrlKey || e.metaKey) && e.key === 'Enter') {
                    e.preventDefault();
                    runSql(query);
                  }
                }}
                rows={4}
                spellCheck={false}
                style={{
                  width: '100%',
                  fontFamily: 'var(--font-mono)',
                  fontSize: 12.5,
                  resize: 'vertical',
                  minHeight: 72,
                }}
              />
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8 }}>
                <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                  <button
                    type="button"
                    className="os-btn os-btn-primary"
                    style={{ height: 26, fontSize: 11.5 }}
                    onClick={() => runSql(query)}
                  >
                    <Play size={12} />
                    <span>SQL 실행 (Ctrl+Enter)</span>
                  </button>
                  {results.length > 0 && (
                    <button
                      type="button"
                      className="os-btn"
                      style={{ height: 26, fontSize: 11.5 }}
                      onClick={handleExportCsv}
                    >
                      <Download size={12} />
                      <span>CSV 내보내기</span>
                    </button>
                  )}
                </div>
                {execInfo && <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>{execInfo}</span>}
              </div>
              {queryError && (
                <div style={{ padding: '6px 10px', borderRadius: 6, background: 'rgba(244,63,94,0.14)', color: '#fda4af', fontSize: 11.5, fontFamily: 'var(--font-mono)' }}>
                  {queryError}
                </div>
              )}
            </div>

            <div style={{ flex: 1, overflow: 'auto', padding: 10 }}>
              {results.length === 0 ? (
                <div style={{ fontSize: 12, color: 'var(--text-secondary)', padding: 12 }}>
                  조회 결과가 여기에 표시됩니다.
                </div>
              ) : (
                results.map((res, idx) => (
                  <div key={idx} style={{ marginBottom: 14, overflowX: 'auto' }}>
                    <table
                      style={{
                        width: '100%',
                        borderCollapse: 'collapse',
                        fontSize: 12,
                        fontFamily: 'var(--font-mono)',
                      }}
                    >
                      <thead>
                        <tr>
                          {res.columns.map((col) => (
                            <th
                              key={col}
                              style={{
                                textAlign: 'left',
                                padding: '6px 10px',
                                borderBottom: '1px solid var(--border-strong)',
                                background: 'var(--surface-panel)',
                                fontWeight: 600,
                                whiteSpace: 'nowrap',
                              }}
                            >
                              {col}
                            </th>
                          ))}
                        </tr>
                      </thead>
                      <tbody>
                        {res.values.map((row, rIdx) => (
                          <tr key={rIdx}>
                            {row.map((cell, cIdx) => (
                              <td
                                key={cIdx}
                                style={{
                                  padding: '5px 10px',
                                  borderBottom: '1px solid var(--border-subtle)',
                                  whiteSpace: 'nowrap',
                                  color: cell === null ? 'var(--text-muted)' : 'var(--text-primary)',
                                }}
                              >
                                {cell === null ? 'NULL' : String(cell)}
                              </td>
                            ))}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
